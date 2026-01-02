const hre = require("hardhat");

async function main() {
  console.log("Deploying DEX and MockERC20 tokens...");
  
  // Deploy MockERC20 tokens
  const MockERC20 = await hre.ethers.getContractFactory("MockERC20");
  const tokenA = await MockERC20.deploy("Token A", "TKA");
  await tokenA.deployed();
  console.log("TokenA deployed to:", tokenA.address);
  
  const tokenB = await MockERC20.deploy("Token B", "TKB");
  await tokenB.deployed();
  console.log("TokenB deployed to:", tokenB.address);
  
  // Deploy DEX
  const DEX = await hre.ethers.getContractFactory("DEX");
  const dex = await DEX.deploy(tokenA.address, tokenB.address);
  await dex.deployed();
  console.log("DEX deployed to:", dex.address);
  
  // Get deployer
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deployer address:", deployer.address);
  
  // Approve tokens
  const approveAmountA = hre.ethers.utils.parseEther("1000000");
  const approveAmountB = hre.ethers.utils.parseEther("1000000");
  
  console.log("Approving tokens...");
  await tokenA.approve(dex.address, approveAmountA);
  await tokenB.approve(dex.address, approveAmountB);
  console.log("Tokens approved");
  
  // Add initial liquidity
  const liquidityA = hre.ethers.utils.parseEther("100");
  const liquidityB = hre.ethers.utils.parseEther("200");
  
  console.log("Adding initial liquidity...");
  await dex.addLiquidity(liquidityA, liquidityB);
  console.log("Initial liquidity added");
  
  // Get reserves
  const [reserveA, reserveB] = await dex.getReserves();
  console.log("ReserveA:", hre.ethers.utils.formatEther(reserveA));
  console.log("ReserveB:", hre.ethers.utils.formatEther(reserveB));
  
  // Get price
  const price = await dex.getPrice();
  console.log("Current price (B/A):", hre.ethers.utils.formatEther(price));
  
  console.log("\nDeployment complete!");
  console.log("DEX Address:", dex.address);
  console.log("TokenA Address:", tokenA.address);
  console.log("TokenB Address:", tokenB.address);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
