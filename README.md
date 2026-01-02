# DEX AMM Project

## Overview

This project implements a simplified Decentralized Exchange (DEX) using the Automated Market Maker (AMM) model, similar to Uniswap V2. The DEX enables users to add liquidity to trading pairs, remove liquidity by burning LP tokens, and swap between two ERC-20 tokens using the constant product formula. Liquidity providers earn trading fees as a percentage of each swap.

The implementation demonstrates core DeFi concepts including non-custodial trading, permissionless liquidity provision, and transparent on-chain transactions using the AMM model instead of traditional order books.

## Features

- **Initial and Subsequent Liquidity Provision**: Users can add liquidity to create a trading pool, with the first provider setting the initial price ratio and subsequent providers maintaining the existing ratio
- **Liquidity Removal with Proportional Share Calculation**: Liquidity providers can withdraw their share of the pool proportionally based on LP tokens
- **Token Swaps Using Constant Product Formula (x * y = k)**: Users can trade between two tokens using the mathematical invariant that the product of reserves remains constant (adjusted for fees)
- **0.3% Trading Fee for Liquidity Providers**: A 0.3% fee is deducted from each swap and remains in the pool, causing it to grow and benefiting all LPs
- **LP Token Minting and Burning**: The contract manages LP token accounting internally, tracking each provider's share of the pool

## Architecture

The DEX is implemented as a single smart contract (`DEX.sol`) that manages:

1. **State Management**: Tracks reserves of both tokens, total liquidity, and individual provider shares
2. **Liquidity Management**: Handles minting of LP tokens on deposit and burning on withdrawal
3. **Swap Execution**: Implements the constant product formula with fee calculation
4. **Price Discovery**: Maintains price based on the current ratio of reserves

### Design Decisions

- **Integrated LP Token System**: LP tokens are tracked using a mapping within the DEX contract rather than a separate ERC-20 contract, simplifying the implementation while maintaining proper accounting
- **ReentrancyGuard**: All external functions that transfer tokens are protected against reentrancy attacks
- **SafeERC20**: Uses OpenZeppelin's SafeERC20 wrapper for safe token transfers
- **Input Validation**: All functions validate inputs to prevent arithmetic errors and edge cases
- **Fee Distribution**: Fees remain in the pool, automatically benefiting all LPs proportionally through pool growth

## Mathematical Implementation

### Constant Product Formula

The core invariant of this AMM is the constant product formula:

$$k = x \times y$$

Where:
- $x$ = reserve of Token A
- $y$ = reserve of Token B
- $k$ = constant (product of reserves)

After a trade, the new reserves must satisfy:
$$k_{new} = x_{new} \times y_{new} \geq k_{old}$$

The inequality holds because the 0.3% fee is retained in the pool, slightly increasing $k$ over time.

### Fee Calculation

The 0.3% fee is applied by reducing the effective input amount:

$$\text{amountInWithFee} = \text{amountIn} \times \frac{997}{1000}$$

Then the output is calculated using the constant product formula:

$$\text{amountOut} = \frac{\text{amountInWithFee} \times \text{reserveOut}}{(\text{reserveIn} \times 1000) + \text{amountInWithFee}}$$

This ensures:
- 0.3% is effectively deducted from the input
- The fee remains in the pool (increases reserves)
- LPs benefit proportionally when they withdraw

### LP Token Minting

**For the first liquidity provider:**
$$\text{liquidityMinted} = \sqrt{\text{amountA} \times \text{amountB}}$$

This geometric mean ensures that both tokens have equal "weight" in determining LP token issuance.

**For subsequent providers:**
$$\text{liquidityMinted} = \min\left(\frac{\text{amountA} \times \text{totalLiquidity}}{\text{reserveA}}, \frac{\text{amountB} \times \text{totalLiquidity}}{\text{reserveB}}\right)$$

This proportional minting maintains the existing price ratio and prevents manipulation.

### Liquidity Removal

When removing liquidity, tokens are returned proportionally:

$$\text{amountA} = \frac{\text{liquidityBurned} \times \text{reserveA}}{\text{totalLiquidity}}$$

$$\text{amountB} = \frac{\text{liquidityBurned} \times \text{reserveB}}{\text{totalLiquidity}}$$

## Setup Instructions

### Prerequisites

- Docker and Docker Compose installed
- Git
- Node.js 18+ (for local development without Docker)

### Installation

#### Using Docker (Recommended)

1. Clone the repository:
```bash
git clone <your-repo-url>
cd dex-amm
```

2. Build and start the Docker environment:
```bash
docker-compose up -d
```

3. Compile contracts:
```bash
docker-compose exec app npm run compile
```

4. Run tests:
```bash
docker-compose exec app npm test
```

5. Check code coverage:
```bash
docker-compose exec app npm run coverage
```

6. Deploy contracts (optional):
```bash
docker-compose exec app npm run deploy
```

7. Stop the Docker environment:
```bash
docker-compose down
```

#### Running Tests Locally (without Docker)

```bash
# Install dependencies
npm install

# Compile contracts
npm run compile

# Run tests
npm test

# Check coverage
npm run coverage

# Run deployment script
npm run deploy
```

## Contract Addresses

This is a local development project. When deployed to a testnet or mainnet, contract addresses would appear here.

Example format (for reference):
```
Network: Sepolia Testnet
DEX: 0x...
TokenA: 0x...
TokenB: 0x...
```

## Known Limitations

1. **Single Pair Only**: This implementation supports only one trading pair. Production systems like Uniswap support multiple pairs
2. **No Slippage Protection**: Users cannot set minimum output amounts. A production implementation should include slippage protection parameters
3. **No Deadline Parameter**: Transactions lack time-based expiration, which could be important on networks with variable block times
4. **Simplified Security**: This is an educational implementation. Production systems require extensive security audits
5. **Integer Division**: Solidity's integer division causes minor rounding differences that accumulate over time
6. **No Flash Swaps**: The implementation doesn't support flash loans/swaps available in advanced AMMs
7. **Simple Token Standard**: Assumes standard ERC-20 tokens. Non-standard tokens may not work

## Security Considerations

1. **Reentrancy Protection**: All functions that transfer tokens use the `nonReentrant` modifier from OpenZeppelin's ReentrancyGuard
2. **Safe Token Transfers**: The contract uses `SafeERC20` for all token transfers, handling non-standard ERC-20 implementations
3. **Input Validation**: All public functions validate inputs:
   - Non-zero amounts required for liquidity operations
   - Sufficient reserves checked before swaps
   - Ownership verified for liquidity removal
4. **Arithmetic Safety**: Solidity 0.8+ provides built-in overflow/underflow protection
5. **Constant Product Verification**: Each swap verifies that the constant product invariant is maintained
6. **Access Control**: Only token holders can add/remove liquidity for their own account

### Potential Attack Vectors Mitigated

- **Reentrancy**: Protected by ReentrancyGuard
- **Front Running**: Not directly prevented but users can use slippage parameters (if implemented)
- **Flash Loan Attacks**: No flash loan functionality in this simple implementation
- **Sandwich Attacks**: Would be prevented by deadline and slippage parameters in production
- **Zero Reserve Checks**: Contract verifies reserves are non-zero before swaps

## Testing

The test suite includes 32 comprehensive test cases covering:

### Liquidity Management (8 tests)
- Initial liquidity provision
- LP token minting for first provider
- Subsequent liquidity additions
- Price ratio maintenance
- Partial liquidity removal
- Correct token return amounts
- Zero amount validation
- Over-withdrawal prevention

### Token Swaps (8 tests)
- Token A to B swaps
- Token B to A swaps
- Fee calculation verification
- Reserve updates
- Constant product verification with fees
- Zero amount validation
- Large swap handling
- Multiple consecutive swaps

### Price Calculations (3 tests)
- Initial price correctness
- Price updates after swaps
- Zero reserve handling

### Fee Distribution (2 tests)
- Fee accumulation over time
- Proportional fee distribution

### Edge Cases (3 tests)
- Very small liquidity amounts
- Very large liquidity amounts
- Unauthorized access prevention

### Events (3 tests)
- LiquidityAdded event emission
- LiquidityRemoved event emission
- Swap event emission

### Reserves (2 tests)
- Correct reserve tracking
- Reserve consistency after operations

Run tests with:
```bash
npm test
```

Expected output:
```
  DEX
    Liquidity Management
      ✓ should allow initial liquidity provision
      ✓ should mint correct LP tokens for first provider
      ...
    Token Swaps
      ✓ should swap token A for token B
      ...
    
  32 passing (Xs)
```

## Key Functions

### Liquidity Functions

```solidity
function addLiquidity(uint256 amountA, uint256 amountB) 
    external returns (uint256 liquidityMinted)
```
Adds tokens to the pool and mints LP tokens. First provider sets initial price; subsequent providers must maintain ratio.

```solidity
function removeLiquidity(uint256 liquidityAmount) 
    external returns (uint256 amountA, uint256 amountB)
```
Burns LP tokens and returns proportional share of both tokens, including accumulated fees.

### Swap Functions

```solidity
function swapAForB(uint256 amountAIn) 
    external returns (uint256 amountBOut)
```
Trades token A for token B using the constant product formula with 0.3% fee.

```solidity
function swapBForA(uint256 amountBIn) 
    external returns (uint256 amountAOut)
```
Trades token B for token A using the constant product formula with 0.3% fee.

### View Functions

```solidity
function getPrice() external view returns (uint256 price)
```
Returns current price of token A in terms of token B (reserveB / reserveA * 10^18).

```solidity
function getReserves() external view returns (uint256 _reserveA, uint256 _reserveB)
```
Returns current reserves of both tokens.

```solidity
function getAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) 
    public pure returns (uint256 amountOut)
```
Calculates output amount for a given input using the constant product formula with fees.

## Gas Optimization Tips

1. **View Functions**: Use `getPrice()` and `getReserves()` to check pool state without transactions
2. **Batch Operations**: Combine multiple liquidity operations in a single transaction when possible
3. **Reentrancy Guard**: Minimal gas overhead; security is critical
4. **SafeERC20**: Small gas cost for safety; worth the trade-off

## Future Enhancements

1. **Slippage Protection**: Add `minAmountOut` parameter to swap functions
2. **Deadline Parameter**: Add time-based transaction expiration
3. **Multiple Pairs**: Support multiple trading pairs in one contract
4. **Oracle Integration**: Price feed from external oracle for security
5. **Flash Loans**: Implement flash loan functionality
6. **Vote Escrow**: Add governance token and voting mechanisms
7. **Multi-hop Swaps**: Allow trades through multiple pools
8. **Concentrated Liquidity**: Uniswap V3-style concentrated liquidity positions

## Common Issues and Solutions

### Tests Failing to Compile
```bash
# Clear cache and reinstall
rm -rf node_modules artifacts cache
npm install
npm run compile
```

### Docker Build Errors
```bash
# Full Docker reset
docker-compose down
docker system prune -a
docker-compose build --no-cache
docker-compose up -d
```

### Test Failures with BigNumber Assertions
Use `.to.be.closeTo()` for approximate comparisons due to integer division rounding:
```javascript
expect(actual).to.be.closeTo(expected, tolerance);
```

## References

- [Uniswap V2 Documentation](https://docs.uniswap.org/protocol/V2/introduction)
- [Constant Product Whitepaper](https://uniswap.org/research/papers/uniswap_v2.pdf)
- [OpenZeppelin Contracts](https://docs.openzeppelin.com/contracts/)
- [Solidity Documentation](https://docs.soliditylang.org/)
- [Hardhat Documentation](https://hardhat.org/docs)

## License

MIT License - See LICENSE file for details

## Author

Created as an educational implementation of Decentralized Exchange with Automated Market Maker protocol.
