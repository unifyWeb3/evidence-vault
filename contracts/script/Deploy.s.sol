// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {EvidenceVault} from "../src/EvidenceVault.sol";

/// @notice Deploy EvidenceVault with the Arc Testnet ERC-20 USDC address.
/// @dev Usage:
///   USDC_ADDRESS=0x3600000000000000000000000000000000000000 \
///   ARC_PRIVATE_KEY=<hex> \
///   forge script script/Deploy.s.sol:DeployEvidenceVault \
///     --rpc-url https://rpc.testnet.arc.io --broadcast --legacy --gas-price 20000000000
contract DeployEvidenceVault is Script {
    function run() external returns (EvidenceVault vault) {
        address usdc = vm.envAddress("USDC_ADDRESS");
        uint256 deployerKey = vm.envUint("ARC_PRIVATE_KEY");

        vm.startBroadcast(deployerKey);
        vault = new EvidenceVault(usdc);
        vm.stopBroadcast();

        console2.log("EvidenceVault deployed at", address(vault));
        console2.log("USDC", usdc);
    }
}
