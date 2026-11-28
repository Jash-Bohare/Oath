// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IOathVault} from "../../src/interfaces/IOathVault.sol";
import {OathVaultTestBase} from "../utils/OathVaultTestBase.sol";

/// @notice Gas of the curator and keeper operations on a vault created through the real factory, in a pool as
///         deep as the real ETH/USDC pool, with the MATH.md §9.1 deposit and bond. Each figure is the execution gas of
///         one external call (without the 21,000 transaction base cost), written to
///         `snapshots/OathVaultGasTest.json` by `vm.snapshotGasLastFrame`. Tests run isolated (each top-level call
///         is its own transaction), so the measured call starts with all storage cold, as a real curator or keeper
///         transaction does.
contract OathVaultGasTest is OathVaultTestBase {
    function setUp() public override {
        super.setUp();
        _createVault(currency0);
        _seedPool(POOL_LIQUIDITY);
        _fundWorkedExample();
        _wait(1 hours);
    }

    function test_gas_startEpoch() public {
        vm.prank(curator);
        vault.startEpoch(RANGE_LOWER, RANGE_UPPER, _noSwap());
        vm.snapshotGasLastFrame("startEpoch");
    }

    function test_gas_rebalance() public {
        _startEpoch(RANGE_LOWER, RANGE_UPPER, _noSwap());
        _nextBlock(1 hours);
        vm.prank(curator);
        vault.rebalance(-199600, -198800, _noSwap());
        vm.snapshotGasLastFrame("rebalance");
    }

    /// @dev Outside flow 40 ticks either side of the start: the difference stays inside the band.
    function test_gas_settleInsideBand() public {
        _startEpoch(RANGE_LOWER, RANGE_UPPER, _noSwap());
        for (uint256 i; i < 4; ++i) {
            _nextBlock(1 hours);
            _moveToTick(START_TICK - 40);
            _nextBlock(1 hours);
            _moveToTick(START_TICK + 40);
        }
        _nextBlock(1 hours);
        _moveToTick(START_TICK);
        _settleAtEnd("settle (inside band)");
        assertEq(vault.getResult(0).payout + vault.getResult(0).fee, 0, "inside the band");
    }

    /// @dev The MATH.md §9.1 loss price: the bond pays depositors.
    function test_gas_settlePayout() public {
        _startEpoch(RANGE_LOWER, RANGE_UPPER, _noSwap());
        _nextBlock(1 days);
        _moveToTick(-201275);
        _settleAtEnd("settle (bond payout)");
        assertGt(vault.getResult(0).payout, 0, "bond paid");
    }

    /// @dev Heavy flow through the tight range: the curator earns a fee (new shares minted).
    function test_gas_settleFee() public {
        _startEpoch(RANGE_LOWER, RANGE_UPPER, _noSwap());
        for (uint256 i; i < 30; ++i) {
            _nextBlock(1 hours);
            _moveToTick(START_TICK - 150);
            _nextBlock(1 hours);
            _moveToTick(START_TICK + 150);
        }
        _nextBlock(1 hours);
        _moveToTick(START_TICK);
        _settleAtEnd("settle (performance fee)");
        assertGt(vault.getResult(0).fee, 0, "fee earned");
    }

    /// @dev Warps to exactly the epoch end in a new block and settles as a keeper.
    function _settleAtEnd(string memory name) internal {
        uint256 end = vault.epochEnd();
        vm.roll(_block() + 1);
        vm.warp(end);
        vm.prank(keeper);
        vault.settle();
        vm.snapshotGasLastFrame(name);
        assertEq(uint8(vault.state()), uint8(IOathVault.State.OPEN), "settled and reopened");
    }
}
