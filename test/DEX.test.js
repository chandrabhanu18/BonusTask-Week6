const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DEX", function() {
    let dex, tokenA, tokenB;
    let owner, addr1, addr2;
    
    beforeEach(async function() {
        [owner, addr1, addr2] = await ethers.getSigners();
        
        const MockERC20 = await ethers.getContractFactory("MockERC20");
        tokenA = await MockERC20.deploy("Token A", "TKA");
        await tokenA.waitForDeployment();
        
        tokenB = await MockERC20.deploy("Token B", "TKB");
        await tokenB.waitForDeployment();
        
        const DEX = await ethers.getContractFactory("DEX");
        dex = await DEX.deploy(await tokenA.getAddress(), await tokenB.getAddress());
        await dex.waitForDeployment();
        
        const amount = ethers.parseEther("1000000");
        
        // Get initial balances
        const ownerBalanceA = await tokenA.balanceOf(owner.address);
        const ownerBalanceB = await tokenB.balanceOf(owner.address);
        
        const dexAddr = await dex.getAddress();
        
        // Only approve and transfer what we have
        const transferAmount = ethers.parseEther("300000");
        await tokenA.approve(dexAddr, transferAmount);
        await tokenB.approve(dexAddr, transferAmount);
        
        await tokenA.transfer(addr1.address, transferAmount);
        await tokenB.transfer(addr1.address, transferAmount);
        await tokenA.transfer(addr2.address, transferAmount);
        await tokenB.transfer(addr2.address, transferAmount);
        
        // Approve DEX from addr1 and addr2
        await tokenA.connect(addr1).approve(dexAddr, transferAmount);
        await tokenB.connect(addr1).approve(dexAddr, transferAmount);
        await tokenA.connect(addr2).approve(dexAddr, transferAmount);
        await tokenB.connect(addr2).approve(dexAddr, transferAmount);
    });
    
    describe("Liquidity Management", function() {
        it("should allow initial liquidity provision", async function() {
            const amountA = ethers.parseEther("100");
            const amountB = ethers.parseEther("200");
            
            await dex.addLiquidity(amountA, amountB);
            
            expect(await dex.reserveA()).to.equal(amountA);
            expect(await dex.reserveB()).to.equal(amountB);
            expect(await dex.totalLiquidity()).to.be.gt(0n);
        });
        
        it("should mint correct LP tokens for first provider", async function() {
            const amountA = ethers.parseEther("100");
            const amountB = ethers.parseEther("200");
            
            await dex.addLiquidity(amountA, amountB);
            
            const expectedLiquidity = BigInt(
                Math.floor(Math.sqrt(Number(amountA) * Number(amountB)))
            );
            
            const liquidityOwner = await dex.liquidity(owner.address);
            expect(liquidityOwner).to.be.closeTo(expectedLiquidity, ethers.parseEther("1"));
        });
        
        it("should allow subsequent liquidity additions", async function() {
            const amountA = ethers.parseEther("100");
            const amountB = ethers.parseEther("200");
            
            await dex.addLiquidity(amountA, amountB);
            
            const amountA2 = ethers.parseEther("50");
            const amountB2 = ethers.parseEther("100");
            
            await dex.connect(addr1).addLiquidity(amountA2, amountB2);
            
            expect(await dex.reserveA()).to.equal(amountA + amountA2);
            expect(await dex.reserveB()).to.equal(amountB + amountB2);
            expect(await dex.liquidity(addr1.address)).to.be.gt(0n);
        });
        
        it("should maintain price ratio on liquidity addition", async function() {
            const amountA = ethers.parseEther("100");
            const amountB = ethers.parseEther("200");
            
            await dex.addLiquidity(amountA, amountB);
            const priceBefore = await dex.getPrice();
            
            await dex.connect(addr1).addLiquidity(amountA, amountB);
            const priceAfter = await dex.getPrice();
            
            expect(priceAfter).to.equal(priceBefore);
        });
        
        it("should allow partial liquidity removal", async function() {
            const amountA = ethers.parseEther("100");
            const amountB = ethers.parseEther("200");
            
            await dex.addLiquidity(amountA, amountB);
            
            const liquidityBefore = await dex.liquidity(owner.address);
            const liquidityToRemove = liquidityBefore / 2n;
            
            await dex.removeLiquidity(liquidityToRemove);
            
            const liquidityAfter = await dex.liquidity(owner.address);
            expect(liquidityAfter).to.equal(liquidityBefore - liquidityToRemove);
        });
        
        it("should return correct token amounts on liquidity removal", async function() {
            const amountA = ethers.parseEther("100");
            const amountB = ethers.parseEther("200");
            
            await dex.addLiquidity(amountA, amountB);
            
            const liquidityToRemove = await dex.liquidity(owner.address);
            const totalLiquidityBefore = await dex.totalLiquidity();
            const reserveABefore = await dex.reserveA();
            const reserveBBefore = await dex.reserveB();
            
            const expectedAmountA = (liquidityToRemove * reserveABefore) / totalLiquidityBefore;
            const expectedAmountB = (liquidityToRemove * reserveBBefore) / totalLiquidityBefore;
            
            const tokenABalanceBefore = await tokenA.balanceOf(owner.address);
            const tokenBBalanceBefore = await tokenB.balanceOf(owner.address);
            
            await dex.removeLiquidity(liquidityToRemove);
            
            const tokenABalanceAfter = await tokenA.balanceOf(owner.address);
            const tokenBBalanceAfter = await tokenB.balanceOf(owner.address);
            
            expect(tokenABalanceAfter - tokenABalanceBefore).to.equal(expectedAmountA);
            expect(tokenBBalanceAfter - tokenBBalanceBefore).to.equal(expectedAmountB);
        });
        
        it("should revert on zero liquidity addition", async function() {
            await expect(
                dex.addLiquidity(0, ethers.parseEther("200"))
            ).to.be.revertedWith("Amounts must be greater than zero");
            
            await expect(
                dex.addLiquidity(ethers.parseEther("100"), 0)
            ).to.be.revertedWith("Amounts must be greater than zero");
        });
        
        it("should revert when removing more liquidity than owned", async function() {
            await dex.addLiquidity(ethers.parseEther("100"), ethers.parseEther("200"));
            
            const liquidityOwned = await dex.liquidity(owner.address);
            const excessLiquidity = liquidityOwned + ethers.parseEther("1");
            
            await expect(
                dex.removeLiquidity(excessLiquidity)
            ).to.be.revertedWith("Insufficient liquidity to remove");
        });
    });
    
    describe("Token Swaps", function() {
        beforeEach(async function() {
            await dex.addLiquidity(ethers.parseEther("100"), ethers.parseEther("200"));
        });
        
        it("should swap token A for token B", async function() {
            const swapAmount = ethers.parseEther("10");
            const tokenBBalanceBefore = await tokenB.balanceOf(addr1.address);
            
            await dex.connect(addr1).swapAForB(swapAmount);
            
            const tokenBBalanceAfter = await tokenB.balanceOf(addr1.address);
            expect(tokenBBalanceAfter - tokenBBalanceBefore).to.be.gt(0n);
        });
        
        it("should swap token B for token A", async function() {
            const swapAmount = ethers.parseEther("20");
            const tokenABalanceBefore = await tokenA.balanceOf(addr1.address);
            
            await dex.connect(addr1).swapBForA(swapAmount);
            
            const tokenABalanceAfter = await tokenA.balanceOf(addr1.address);
            expect(tokenABalanceAfter - tokenABalanceBefore).to.be.gt(0n);
        });
        
        it("should calculate correct output amount with fee", async function() {
            const amountIn = ethers.parseEther("10");
            const reserveIn = await dex.reserveA();
            const reserveOut = await dex.reserveB();
            
            const amountOut = await dex.getAmountOut(amountIn, reserveIn, reserveOut);
            
            const amountInWithFee = (amountIn * 997n) / 1000n;
            const expectedOut = (amountInWithFee * reserveOut) / (reserveIn + amountInWithFee);
            
            expect(amountOut).to.be.closeTo(expectedOut, expectedOut / 100n);
        });
        
        it("should update reserves after swap", async function() {
            const reserveABefore = await dex.reserveA();
            const reserveBBefore = await dex.reserveB();
            const swapAmount = ethers.parseEther("10");
            
            await dex.connect(addr1).swapAForB(swapAmount);
            
            const reserveAAfter = await dex.reserveA();
            const reserveBAfter = await dex.reserveB();
            
            expect(reserveAAfter).to.equal(reserveABefore + swapAmount);
            expect(reserveBAfter).to.be.lt(reserveBBefore);
        });
        
        it("should increase k after swap due to fees", async function() {
            const reserveABefore = await dex.reserveA();
            const reserveBBefore = await dex.reserveB();
            const kBefore = reserveABefore * reserveBBefore;
            
            const swapAmount = ethers.parseEther("10");
            await dex.connect(addr1).swapAForB(swapAmount);
            
            const reserveAAfter = await dex.reserveA();
            const reserveBAfter = await dex.reserveB();
            const kAfter = reserveAAfter * reserveBAfter;
            
            expect(kAfter).to.be.gte(kBefore);
        });
        
        it("should revert on zero swap amount", async function() {
            await expect(
                dex.connect(addr1).swapAForB(0)
            ).to.be.revertedWith("Amount must be greater than zero");
            
            await expect(
                dex.connect(addr1).swapBForA(0)
            ).to.be.revertedWith("Amount must be greater than zero");
        });
        
        it("should handle large swaps with high price impact", async function() {
            const largeSwapAmount = ethers.parseEther("1000");
            
            const amountOut = await dex.getAmountOut(
                largeSwapAmount,
                await dex.reserveA(),
                await dex.reserveB()
            );
            
            expect(amountOut).to.be.gt(0n);
            expect(amountOut).to.be.lt(await dex.reserveB());
        });
        
        it("should handle multiple consecutive swaps", async function() {
            const swapAmount = ethers.parseEther("5");
            
            for (let i = 0; i < 3; i++) {
                const reserveA = await dex.reserveA();
                const reserveB = await dex.reserveB();
                const amountOut = await dex.getAmountOut(swapAmount, reserveA, reserveB);
                
                expect(amountOut).to.be.gt(0n);
                
                if (i % 2 === 0) {
                    await dex.connect(addr1).swapAForB(swapAmount);
                } else {
                    await dex.connect(addr1).swapBForA(swapAmount);
                }
            }
        });
    });
    
    describe("Price Calculations", function() {
        it("should return correct initial price", async function() {
            const amountA = ethers.parseEther("100");
            const amountB = ethers.parseEther("200");
            
            await dex.addLiquidity(amountA, amountB);
            
            const price = await dex.getPrice();
            const expectedPrice = (amountB * ethers.parseEther("1")) / amountA;
            
            expect(price).to.equal(expectedPrice);
        });
        
        it("should update price after swaps", async function() {
            await dex.addLiquidity(ethers.parseEther("100"), ethers.parseEther("200"));
            
            const priceBefore = await dex.getPrice();
            const swapAmount = ethers.parseEther("10");
            await dex.connect(addr1).swapAForB(swapAmount);
            
            const priceAfter = await dex.getPrice();
            expect(priceAfter).to.be.lt(priceBefore);
        });
        
        it("should handle price queries with zero reserves gracefully", async function() {
            await expect(
                dex.getPrice()
            ).to.be.revertedWith("Reserve A is zero");
        });
    });
    
    describe("Fee Distribution", function() {
        it("should accumulate fees for liquidity providers", async function() {
            await dex.addLiquidity(ethers.parseEther("100"), ethers.parseEther("200"));
            
            const lpTokensBefore = await dex.liquidity(owner.address);
            const reserveABefore = await dex.reserveA();
            const reserveBBefore = await dex.reserveB();
            
            const swapAmount = ethers.parseEther("10");
            for (let i = 0; i < 10; i++) {
                if (i % 2 === 0) {
                    await dex.connect(addr1).swapAForB(swapAmount);
                } else {
                    await dex.connect(addr2).swapBForA(swapAmount);
                }
            }
            
            const lpTokensAfter = await dex.liquidity(owner.address);
            expect(lpTokensAfter).to.equal(lpTokensBefore);
            
            const reserveAAfter = await dex.reserveA();
            const reserveBAfter = await dex.reserveB();
            const kBefore = reserveABefore * reserveBBefore;
            const kAfter = reserveAAfter * reserveBAfter;
            
            expect(kAfter).to.be.gte(kBefore);
        });
        
        it("should distribute fees proportionally to LP share", async function() {
            await dex.addLiquidity(ethers.parseEther("100"), ethers.parseEther("200"));
            
            const swapAmount = ethers.parseEther("5");
            for (let i = 0; i < 5; i++) {
                await dex.connect(addr1).swapAForB(swapAmount);
            }
            
            const lpOwner = await dex.liquidity(owner.address);
            
            const balanceABefore = await tokenA.balanceOf(owner.address);
            const balanceBBefore = await tokenB.balanceOf(owner.address);
            
            await dex.removeLiquidity(lpOwner);
            
            const balanceAAfter = await tokenA.balanceOf(owner.address);
            const balanceBAfter = await tokenB.balanceOf(owner.address);
            
            const gainA = balanceAAfter - balanceABefore;
            const gainB = balanceBAfter - balanceBBefore;
            
            expect(gainA).to.be.gt(0n);
            expect(gainB).to.be.gt(0n);
        });
    });
    
    describe("Edge Cases", function() {
        it("should handle very small liquidity amounts", async function() {
            const tinyAmount = 100n;
            
            await dex.addLiquidity(tinyAmount, tinyAmount);
            expect(await dex.totalLiquidity()).to.be.gt(0n);
        });
        
        it("should handle very large liquidity amounts", async function() {
            const largeAmount = ethers.parseEther("100000");
            
            await dex.addLiquidity(largeAmount, largeAmount);
            expect(await dex.reserveA()).to.equal(largeAmount);
            expect(await dex.reserveB()).to.equal(largeAmount);
        });
        
        it("should prevent unauthorized access", async function() {
            await dex.addLiquidity(ethers.parseEther("100"), ethers.parseEther("200"));
            
            const liquidityOfAddr1 = await dex.liquidity(addr1.address);
            expect(liquidityOfAddr1).to.equal(0n);
            
            await expect(
                dex.connect(addr1).removeLiquidity(ethers.parseEther("1"))
            ).to.be.revertedWith("Insufficient liquidity to remove");
        });
    });
    
    describe("Events", function() {
        it("should emit LiquidityAdded event", async function() {
            const amountA = ethers.parseEther("100");
            const amountB = ethers.parseEther("200");
            
            await expect(dex.addLiquidity(amountA, amountB))
                .to.emit(dex, "LiquidityAdded");
        });
        
        it("should emit LiquidityRemoved event", async function() {
            await dex.addLiquidity(ethers.parseEther("100"), ethers.parseEther("200"));
            
            const liquidityToRemove = (await dex.liquidity(owner.address)) / 2n;
            
            await expect(dex.removeLiquidity(liquidityToRemove))
                .to.emit(dex, "LiquidityRemoved");
        });
        
        it("should emit Swap event", async function() {
            await dex.addLiquidity(ethers.parseEther("100"), ethers.parseEther("200"));
            
            const swapAmount = ethers.parseEther("10");
            
            await expect(dex.connect(addr1).swapAForB(swapAmount))
                .to.emit(dex, "Swap");
        });
    });
    
    describe("Reserves", function() {
        it("should correctly track reserves", async function() {
            const reserves = await dex.getReserves();
            expect(reserves._reserveA).to.equal(0n);
            expect(reserves._reserveB).to.equal(0n);
            
            const amountA = ethers.parseEther("100");
            const amountB = ethers.parseEther("200");
            
            await dex.addLiquidity(amountA, amountB);
            
            const reservesAfter = await dex.getReserves();
            expect(reservesAfter._reserveA).to.equal(amountA);
            expect(reservesAfter._reserveB).to.equal(amountB);
        });
        
        it("should maintain correct reserves after multiple operations", async function() {
            await dex.addLiquidity(ethers.parseEther("100"), ethers.parseEther("200"));
            await dex.connect(addr1).addLiquidity(ethers.parseEther("50"), ethers.parseEther("100"));
            
            const reservesBefore = await dex.getReserves();
            
            await dex.connect(addr2).swapAForB(ethers.parseEther("10"));
            
            const reservesAfter = await dex.getReserves();
            
            expect(reservesAfter._reserveA).to.be.gt(reservesBefore._reserveA);
            expect(reservesAfter._reserveB).to.be.lt(reservesBefore._reserveB);
        });
    });
});
