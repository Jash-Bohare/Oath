// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {IOathHook} from "./interfaces/IOathHook.sol";
import {IOathVault} from "./interfaces/IOathVault.sol";
import {OathVault} from "./OathVault.sol";

/// @title OathVaultDeployer
/// @notice Holds `OathVault`'s creation code on behalf of `OathFactory`. A contract that runs `new OathVault` carries
///         the vault's whole creation code in its own runtime code, which would put the factory over the EIP-170
///         contract size limit (24,576 bytes). The factory deploys this contract in its constructor and is its only
///         caller. No owner, no storage.
contract OathVaultDeployer {
    address private immutable FACTORY;

    /// @dev Deployed by `OathFactory`'s constructor, which becomes the only allowed caller.
    constructor() {
        FACTORY = msg.sender;
    }

    /// @notice Deploys a vault whose `factory()` is the factory. Only the factory, which has already validated the
    ///         curator and `params` and built `key` with its hook.
    /// @param manager The Uniswap v4 PoolManager.
    /// @param hook The pool's Oath hook.
    /// @param key The vault's pool key.
    /// @param curator The curator.
    /// @param params The vault's fixed parameters (MATH.md §12).
    /// @return vault The new vault.
    function deploy(
        IPoolManager manager,
        IOathHook hook,
        PoolKey calldata key,
        address curator,
        IOathVault.VaultParams calldata params
    ) external returns (address vault) {
        if (msg.sender != FACTORY) revert IOathVault.OnlyFactory();
        vault = address(new OathVault(manager, hook, key, curator, FACTORY, params));
    }
}
