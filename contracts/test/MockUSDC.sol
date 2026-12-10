// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract MockUSDC {
    string public name = "USD Coin";
    string public symbol = "USDC";
    uint8 public decimals = 6;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    bool public feeOnTransfer;
    uint256 public feeBps;
    address public transferCallback;

    function setFeeOnTransfer(bool enabled, uint256 bps) external {
        feeOnTransfer = enabled;
        feeBps = bps;
    }

    function setTransferCallback(address callback) external {
        transferCallback = callback;
    }

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _transfer(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        require(allowed >= amount, "allowance");
        if (allowed != type(uint256).max) {
            allowance[from][msg.sender] = allowed - amount;
        }
        _transfer(from, to, amount);
        return true;
    }

    function _transfer(address from, address to, uint256 amount) internal {
        require(balanceOf[from] >= amount, "balance");
        balanceOf[from] -= amount;
        uint256 received = amount;
        if (feeOnTransfer) {
            uint256 fee = (amount * feeBps) / 10_000;
            received = amount - fee;
            balanceOf[address(0xfee)] += fee;
        }
        balanceOf[to] += received;
        if (transferCallback != address(0)) {
            ITransferCallback(transferCallback).onTransfer();
        }
    }
}

interface ITransferCallback {
    function onTransfer() external;
}
