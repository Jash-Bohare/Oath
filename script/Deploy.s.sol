// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {Hooks} from "@uniswap/v4-core/src/libraries/Hooks.sol";
import {HookMiner} from "@uniswap/v4-periphery/src/utils/HookMiner.sol";
import {IOathHook} from "../src/interfaces/IOathHook.sol";
import {OathFactory} from "../src/OathFactory.sol";
import {OathHook} from "../src/OathHook.sol";

/// @title Deploy
/// @notice Deploys the Oath hook and factory against an existing Uniswap v4 PoolManager (`POOL_MANAGER`).
/// @dev The hook and the factory point at each other: the hook stores its factory in its constructor, and the
///      factory's constructor checks `hook.factory() == address(this)`. So the script first predicts the factory's
///      CREATE address (the broadcaster's nonce after the hook deployment), then mines a CREATE2 salt that puts the
///      hook at an address whose low 14 bits are exactly its permission flags (0x2AA0), deploys the hook by calling
///      the deterministic CREATE2 deployer, and deploys the factory at the predicted address.
///
///      forge script script/Deploy.s.sol --rpc-url unichain_sepolia --account <keystore> --broadcast --verify
contract Deploy is Script {
    /// @notice The deterministic CREATE2 deployer (calldata: 32-byte salt, then init code; returns the address).
    ///         Called directly, since `forge script` does not route `new X{salt: s}()` through it in every mode.
    address internal constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;

    /// @notice OathHook permission flags: beforeInitialize | beforeAddLiquidity | beforeRemoveLiquidity |
    ///         beforeSwap | beforeDonate = 0x2AA0.
    uint160 internal constant HOOK_FLAGS = Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_ADD_LIQUIDITY_FLAG
        | Hooks.BEFORE_REMOVE_LIQUIDITY_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.BEFORE_DONATE_FLAG;

    error HookDeployFailed(address expected);
    error FactoryAddressMismatch(address expected, address actual);
    error NoPoolManager(address manager);

    /// @notice Deploys `OathHook` and `OathFactory` and logs both addresses.
    /// @return hook The hook, at a flagged address.
    /// @return factory The factory, wired to the hook.
    function run() external returns (OathHook hook, OathFactory factory) {
        IPoolManager manager = IPoolManager(vm.envAddress("POOL_MANAGER"));
        if (address(manager).code.length == 0) revert NoPoolManager(address(manager));

        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();

        // The hook deployment is the broadcaster's next transaction; the factory comes right after it.
        address factoryAddress = vm.computeCreateAddress(deployer, vm.getNonce(deployer) + 1);
        (address hookAddress, bytes32 salt) = HookMiner.find(
            CREATE2_DEPLOYER, HOOK_FLAGS, type(OathHook).creationCode, abi.encode(manager, factoryAddress)
        );

        bytes memory initCode = abi.encodePacked(type(OathHook).creationCode, abi.encode(manager, factoryAddress));
        (bool ok, bytes memory ret) = CREATE2_DEPLOYER.call(abi.encodePacked(salt, initCode));
        if (!ok || ret.length != 20 || address(bytes20(ret)) != hookAddress || hookAddress.code.length == 0) {
            revert HookDeployFailed(hookAddress);
        }
        hook = OathHook(hookAddress);

        factory = new OathFactory(manager, IOathHook(address(hook)));
        if (address(factory) != factoryAddress) revert FactoryAddressMismatch(factoryAddress, address(factory));
        vm.stopBroadcast();

        console2.log("PoolManager", address(manager));
        console2.log("OathHook   ", address(hook));
        console2.log("OathFactory", address(factory));
    }
}
