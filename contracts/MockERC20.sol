// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MockERC20 - Simple ERC-20 token for testing
/// @notice This contract creates a basic ERC-20 token for DEX testing
contract MockERC20 is ERC20 {
    /// @notice Initialize the mock ERC-20 token
    /// @param name The name of the token
    /// @param symbol The symbol of the token
    constructor(string memory name, string memory symbol) ERC20(name, symbol) {
        _mint(msg.sender, 1000000 * 10**18); // Mint 1 million tokens
    }
    
    /// @notice Mint tokens for testing
    /// @param to The address to mint tokens to
    /// @param amount The amount of tokens to mint
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
