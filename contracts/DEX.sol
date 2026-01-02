// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/// @title DEX - Decentralized Exchange with Automated Market Maker
/// @notice A simplified Uniswap V2-like AMM implementation using the constant product formula
contract DEX is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ============ State Variables ============
    address public tokenA;
    address public tokenB;
    uint256 public reserveA;
    uint256 public reserveB;
    uint256 public totalLiquidity;
    
    mapping(address => uint256) public liquidity;
    
    // Fee percentage: 0.3% = 3/1000
    uint256 private constant FEE_NUMERATOR = 997;
    uint256 private constant FEE_DENOMINATOR = 1000;
    
    // ============ Events ============
    /// @notice Emitted when liquidity is added to the pool
    event LiquidityAdded(address indexed provider, uint256 amountA, uint256 amountB, uint256 liquidityMinted);
    
    /// @notice Emitted when liquidity is removed from the pool
    event LiquidityRemoved(address indexed provider, uint256 amountA, uint256 amountB, uint256 liquidityBurned);
    
    /// @notice Emitted when a swap occurs
    event Swap(address indexed trader, address indexed tokenIn, address indexed tokenOut, uint256 amountIn, uint256 amountOut);
    
    // ============ Constructor ============
    
    /// @notice Initialize the DEX with two token addresses
    /// @param _tokenA Address of first token
    /// @param _tokenB Address of second token
    constructor(address _tokenA, address _tokenB) {
        require(_tokenA != address(0) && _tokenB != address(0), "Invalid token addresses");
        require(_tokenA != _tokenB, "Tokens must be different");
        tokenA = _tokenA;
        tokenB = _tokenB;
    }
    
    // ============ Liquidity Management Functions ============
    
    /// @notice Add liquidity to the pool
    /// @param amountA Amount of token A to add
    /// @param amountB Amount of token B to add
    /// @return liquidityMinted Amount of LP tokens minted
    function addLiquidity(uint256 amountA, uint256 amountB)
        external
        nonReentrant
        returns (uint256 liquidityMinted)
    {
        require(amountA > 0 && amountB > 0, "Amounts must be greater than zero");
        
        // Transfer tokens from user to contract
        IERC20(tokenA).safeTransferFrom(msg.sender, address(this), amountA);
        IERC20(tokenB).safeTransferFrom(msg.sender, address(this), amountB);
        
        // Calculate liquidity to mint
        if (totalLiquidity == 0) {
            // First liquidity provider: mint sqrt(amountA * amountB)
            liquidityMinted = _sqrt(amountA * amountB);
            require(liquidityMinted > 0, "Insufficient liquidity minted");
        } else {
            // Subsequent providers: mint proportionally based on first token
            // liquidityMinted = (amountA * totalLiquidity) / reserveA
            uint256 liquidityA = (amountA * totalLiquidity) / reserveA;
            uint256 liquidityB = (amountB * totalLiquidity) / reserveB;
            
            // Use the minimum to maintain the price ratio
            liquidityMinted = liquidityA < liquidityB ? liquidityA : liquidityB;
            require(liquidityMinted > 0, "Insufficient liquidity minted");
        }
        
        // Update state
        reserveA += amountA;
        reserveB += amountB;
        totalLiquidity += liquidityMinted;
        liquidity[msg.sender] += liquidityMinted;
        
        emit LiquidityAdded(msg.sender, amountA, amountB, liquidityMinted);
    }
    
    /// @notice Remove liquidity from the pool
    /// @param liquidityAmount Amount of LP tokens to burn
    /// @return amountA Amount of token A returned
    /// @return amountB Amount of token B returned
    function removeLiquidity(uint256 liquidityAmount)
        external
        nonReentrant
        returns (uint256 amountA, uint256 amountB)
    {
        require(liquidityAmount > 0, "Liquidity amount must be greater than zero");
        require(liquidity[msg.sender] >= liquidityAmount, "Insufficient liquidity to remove");
        
        // Calculate amounts to return proportionally
        amountA = (liquidityAmount * reserveA) / totalLiquidity;
        amountB = (liquidityAmount * reserveB) / totalLiquidity;
        
        require(amountA > 0 && amountB > 0, "Insufficient amounts to remove");
        
        // Update state
        liquidity[msg.sender] -= liquidityAmount;
        totalLiquidity -= liquidityAmount;
        reserveA -= amountA;
        reserveB -= amountB;
        
        // Transfer tokens back to user
        IERC20(tokenA).safeTransfer(msg.sender, amountA);
        IERC20(tokenB).safeTransfer(msg.sender, amountB);
        
        emit LiquidityRemoved(msg.sender, amountA, amountB, liquidityAmount);
    }
    
    // ============ Swap Functions ============
    
    /// @notice Swap token A for token B
    /// @param amountAIn Amount of token A to swap
    /// @return amountBOut Amount of token B received
    function swapAForB(uint256 amountAIn)
        external
        nonReentrant
        returns (uint256 amountBOut)
    {
        require(amountAIn > 0, "Amount must be greater than zero");
        require(reserveA > 0 && reserveB > 0, "Insufficient liquidity in pool");
        
        // Transfer token A from user to contract
        IERC20(tokenA).safeTransferFrom(msg.sender, address(this), amountAIn);
        
        // Calculate output amount with fee
        amountBOut = getAmountOut(amountAIn, reserveA, reserveB);
        require(amountBOut > 0, "Insufficient output amount");
        require(amountBOut <= reserveB, "Insufficient liquidity for swap");
        
        // Update reserves
        uint256 newReserveA = reserveA + amountAIn;
        uint256 newReserveB = reserveB - amountBOut;
        
        // Verify constant product formula (k should not decrease)
        require(
            newReserveA * newReserveB >= reserveA * reserveB,
            "Constant product violation"
        );
        
        reserveA = newReserveA;
        reserveB = newReserveB;
        
        // Transfer token B to user
        IERC20(tokenB).safeTransfer(msg.sender, amountBOut);
        
        emit Swap(msg.sender, tokenA, tokenB, amountAIn, amountBOut);
    }
    
    /// @notice Swap token B for token A
    /// @param amountBIn Amount of token B to swap
    /// @return amountAOut Amount of token A received
    function swapBForA(uint256 amountBIn)
        external
        nonReentrant
        returns (uint256 amountAOut)
    {
        require(amountBIn > 0, "Amount must be greater than zero");
        require(reserveA > 0 && reserveB > 0, "Insufficient liquidity in pool");
        
        // Transfer token B from user to contract
        IERC20(tokenB).safeTransferFrom(msg.sender, address(this), amountBIn);
        
        // Calculate output amount with fee
        amountAOut = getAmountOut(amountBIn, reserveB, reserveA);
        require(amountAOut > 0, "Insufficient output amount");
        require(amountAOut <= reserveA, "Insufficient liquidity for swap");
        
        // Update reserves
        uint256 newReserveB = reserveB + amountBIn;
        uint256 newReserveA = reserveA - amountAOut;
        
        // Verify constant product formula (k should not decrease)
        require(
            newReserveA * newReserveB >= reserveA * reserveB,
            "Constant product violation"
        );
        
        reserveA = newReserveA;
        reserveB = newReserveB;
        
        // Transfer token A to user
        IERC20(tokenA).safeTransfer(msg.sender, amountAOut);
        
        emit Swap(msg.sender, tokenB, tokenA, amountBIn, amountAOut);
    }
    
    // ============ Price Functions ============
    
    /// @notice Get current price of token A in terms of token B
    /// @return price Current price (reserveB / reserveA)
    function getPrice() external view returns (uint256 price) {
        require(reserveA > 0, "Reserve A is zero");
        price = (reserveB * 10**18) / reserveA;
    }
    
    /// @notice Get current reserves
    /// @return _reserveA Current reserve of token A
    /// @return _reserveB Current reserve of token B
    function getReserves() external view returns (uint256 _reserveA, uint256 _reserveB) {
        _reserveA = reserveA;
        _reserveB = reserveB;
    }
    
    /// @notice Calculate amount of token out received for given amount of token in
    /// @param amountIn Amount of input token
    /// @param reserveIn Reserve of input token
    /// @param reserveOut Reserve of output token
    /// @return amountOut Amount of output token (after 0.3% fee)
    function getAmountOut(
        uint256 amountIn,
        uint256 reserveIn,
        uint256 reserveOut
    ) public pure returns (uint256 amountOut) {
        require(amountIn > 0, "Invalid input amount");
        require(reserveIn > 0 && reserveOut > 0, "Invalid reserves");
        
        // Apply 0.3% fee: amountInWithFee = amountIn * 0.997
        uint256 amountInWithFee = amountIn * FEE_NUMERATOR;
        
        // Use constant product formula: k = x * y
        // (x + amountInWithFee) * (y - amountOut) = k
        // amountOut = y - (k / (x + amountInWithFee))
        uint256 numerator = amountInWithFee * reserveOut;
        uint256 denominator = (reserveIn * FEE_DENOMINATOR) + amountInWithFee;
        amountOut = numerator / denominator;
    }
    
    // ============ Internal Helper Functions ============
    
    /// @notice Calculate integer square root using Babylonian method
    /// @param x Number to find square root of
    /// @return y Square root of x
    function _sqrt(uint256 x) internal pure returns (uint256 y) {
        if (x == 0) return 0;
        uint256 z = (x + 1) / 2;
        y = x;
        while (z < y) {
            y = z;
            z = (x / z + z) / 2;
        }
    }
}
