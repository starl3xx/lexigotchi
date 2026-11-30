// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {IERC1155} from "@openzeppelin/contracts/token/ERC1155/IERC1155.sol";
import {IERC1155Receiver} from "@openzeppelin/contracts/token/ERC1155/IERC1155Receiver.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {MockERC20} from "./mocks/MockERC20.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {MockUsdcWordAdapter, IMintableWord} from "./mocks/MockUsdcWordAdapter.sol";
import {FeeRouter} from "../src/FeeRouter.sol";
import {Cosmetics} from "../src/Cosmetics.sol";
import {Shop, IPackPricePeg} from "../src/Shop.sol";
import {ICosmetics} from "../src/interfaces/ICosmetics.sol";
import {IFeeRouter, FeeSource} from "../src/interfaces/IFeeRouter.sol";

contract CosmeticsPeg is IPackPricePeg {
    function packPrice() external pure returns (uint256) {
        return 4_220_000 ether;
    }
}

/// @dev Smart-contract recipient that attempts to re-enter Shop.buy or Shop.sweep inside onERC1155Received.
contract ReentrantRecipient is IERC1155Receiver {
    Shop public immutable shop;
    bool public trySweep;
    bytes4 public caughtSelector;

    constructor(Shop _shop, bool _trySweep) {
        shop = _shop;
        trySweep = _trySweep;
    }

    function onERC1155Received(address, address, uint256 id, uint256, bytes calldata) external returns (bytes4) {
        if (trySweep) {
            try shop.sweep(0) {}
            catch (bytes memory reason) {
                caughtSelector = bytes4(reason);
            }
        } else {
            try shop.buy(id, address(this), 0) {}
            catch (bytes memory reason) {
                caughtSelector = bytes4(reason);
            }
        }
        return this.onERC1155Received.selector;
    }

    function onERC1155BatchReceived(address, address, uint256[] calldata, uint256[] calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        return this.onERC1155BatchReceived.selector;
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IERC1155Receiver).interfaceId || interfaceId == type(IERC165).interfaceId;
    }
}

/// @dev Contract that does NOT implement IERC1155Receiver — minting to it must revert the whole buy atomically.
contract NonReceiver {}

contract CosmeticsTest is Test {
    MockERC20 word;
    MockUSDC usdc;
    FeeRouter feeRouter;
    CosmeticsPeg peg;
    MockUsdcWordAdapter adapter;
    Cosmetics cosmetics;
    Shop shop;

    address studio = makeAddr("studio");
    address treasury = makeAddr("treasury");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    function setUp() public {
        word = new MockERC20();
        usdc = new MockUSDC(makeAddr("signer"), address(this));
        feeRouter = new FeeRouter(word, treasury, address(this));
        feeRouter.setSplit(FeeSource.ROYALTY, FeeRouter.Split(10_000, 0, 0, 0));
        feeRouter.setSplit(FeeSource.SHOP, FeeRouter.Split(10_000, 0, 0, 0));
        peg = new CosmeticsPeg();
        adapter = new MockUsdcWordAdapter(usdc, IMintableWord(address(word)), 4_220_000 ether, address(this));
        cosmetics = new Cosmetics(
            "https://lexigotchi.fun/api/cosmetic/{id}",
            "https://lexigotchi.fun/api/collection/cosmetics",
            studio,
            250,
            address(this)
        );
        shop = new Shop(
            word,
            IFeeRouter(address(feeRouter)),
            usdc,
            ICosmetics(address(cosmetics)),
            adapter,
            studio,
            peg,
            1e6,
            1_000,
            address(this)
        );
        cosmetics.setMinter(address(shop), true);
        feeRouter.setCollector(address(shop), true);

        usdc.mint(alice, 100e6);
        vm.prank(alice);
        usdc.approve(address(shop), type(uint256).max);
    }

    function test_buyMintsItemIdToRecipientAndTracksSupply() public {
        uint256 faceId = shop.addItem(5e6, 0, 0, 25, true);
        uint256 caseId = shop.addItem(2e6, 0, 0, 0, true);

        vm.startPrank(alice);
        shop.buy(faceId, alice, 0);
        // Gift purchase: Alice pays, Bob receives the ERC-1155.
        shop.buy(faceId, bob, 0);
        // Stackable accessory: Alice buys two plastic cases.
        shop.buy(caseId, alice, 0);
        shop.buy(caseId, alice, 0);
        vm.stopPrank();

        assertEq(cosmetics.balanceOf(alice, faceId), 1);
        assertEq(cosmetics.balanceOf(bob, faceId), 1);
        assertEq(cosmetics.totalSupply(faceId), 2);
        assertEq(cosmetics.balanceOf(alice, caseId), 2);
        assertEq(cosmetics.totalSupply(caseId), 2);
    }

    function test_transferMovesOwnershipBetweenWallets() public {
        uint256 faceId = shop.addItem(5e6, 0, 0, 25, true);
        vm.prank(alice);
        shop.buy(faceId, alice, 0);

        vm.prank(alice);
        cosmetics.safeTransferFrom(alice, bob, faceId, 1, "");

        assertEq(cosmetics.balanceOf(alice, faceId), 0);
        assertEq(cosmetics.balanceOf(bob, faceId), 1);
        assertEq(cosmetics.totalSupply(faceId), 1);
    }

    function test_onlyMinterCanCallMint() public {
        vm.prank(alice);
        vm.expectRevert(Cosmetics.NotMinter.selector);
        cosmetics.mint(alice, 1, 1);

        // Even the owner cannot bypass `minter` via `mint` (gifts go through `mintGift`).
        vm.expectRevert(Cosmetics.NotMinter.selector);
        cosmetics.mint(alice, 1, 1);
    }

    function test_initializerLatchAndMultiMinter() public {
        address separateOwner = makeAddr("separateOwner");
        Cosmetics fresh = new Cosmetics("", "", studio, 250, separateOwner);

        // Deployer cannot bootstrap with allowed=false.
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, address(this)));
        fresh.setMinter(address(shop), false);

        // First setMinter(..., true) by deployer succeeds once while !_bootstrapped.
        fresh.setMinter(address(shop), true);
        assertTrue(fresh.isMinter(address(shop)));

        // Second call by deployer is permanently rejected once bootstrapped.
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, address(this)));
        fresh.setMinter(bob, true);

        // Owner can authorize multiple minters concurrently, revoke one, and cannot set zero address.
        vm.startPrank(separateOwner);
        vm.expectRevert(Cosmetics.ZeroAddress.selector);
        fresh.setMinter(address(0), true);
        fresh.setMinter(bob, true);
        vm.stopPrank();
        assertTrue(fresh.isMinter(address(shop)));
        assertTrue(fresh.isMinter(bob));

        // Second minter can mint independently while first stays active.
        vm.prank(bob);
        fresh.mint(alice, 42, 1);
        assertEq(fresh.balanceOf(alice, 42), 1);

        // Owner revokes bob; bob can no longer mint, shop remains authorized.
        vm.prank(separateOwner);
        fresh.setMinter(bob, false);
        assertFalse(fresh.isMinter(bob));
        assertTrue(fresh.isMinter(address(shop)));
        vm.prank(bob);
        vm.expectRevert(Cosmetics.NotMinter.selector);
        fresh.mint(alice, 42, 1);
    }

    function test_bootstrapLatchClosedWhenOwnerIsDeployerOrOwnerActsFirst() public {
        // Case 1: deployer == initialOwner (the default DeployShop path). After transferring
        // ownership via Ownable2Step, the old deployer cannot reuse the bootstrap path.
        address newOwner = makeAddr("newOwner");
        Cosmetics selfOwned = new Cosmetics("", "", studio, 250, address(this));
        selfOwned.setMinter(address(shop), true);
        selfOwned.transferOwnership(newOwner);
        vm.prank(newOwner);
        selfOwned.acceptOwnership();

        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, address(this)));
        selfOwned.setMinter(bob, true);

        // Even if the deployer never called setMinter before transferring ownership, the latch is closed.
        Cosmetics selfOwnedUnused = new Cosmetics("", "", studio, 250, address(this));
        selfOwnedUnused.transferOwnership(newOwner);
        vm.prank(newOwner);
        selfOwnedUnused.acceptOwnership();

        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, address(this)));
        selfOwnedUnused.setMinter(bob, true);

        // Case 2: separate owner acts first; deployer's bootstrap latch is permanently closed too.
        Cosmetics separateOwned = new Cosmetics("", "", studio, 250, newOwner);
        vm.prank(newOwner);
        separateOwned.setMinter(address(shop), true);

        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, address(this)));
        separateOwned.setMinter(bob, true);
    }

    function test_mintGiftAirdropsGiftOnlyFaces() public {
        uint256 holidayId = 1001;
        address[] memory recipients = new address[](2);
        recipients[0] = alice;
        recipients[1] = bob;

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        cosmetics.mintGift(recipients, holidayId);

        cosmetics.mintGift(recipients, holidayId);
        assertEq(cosmetics.balanceOf(alice, holidayId), 1);
        assertEq(cosmetics.balanceOf(bob, holidayId), 1);
        assertEq(cosmetics.totalSupply(holidayId), 2);
    }

    function test_metadataRoyaltiesAndInterfaces() public {
        assertEq(cosmetics.name(), "Lexigotchi Cosmetics");
        assertEq(cosmetics.symbol(), "LEXICOSMETIC");
        assertEq(cosmetics.uri(1), "https://lexigotchi.fun/api/cosmetic/{id}");
        assertEq(cosmetics.contractURI(), "https://lexigotchi.fun/api/collection/cosmetics");
        assertTrue(cosmetics.supportsInterface(type(IERC1155).interfaceId));
        assertTrue(cosmetics.supportsInterface(type(IERC2981).interfaceId));

        (address receiver, uint256 amount) = cosmetics.royaltyInfo(1, 10_000);
        assertEq(receiver, studio);
        assertEq(amount, 250);

        vm.expectRevert(Cosmetics.RoyaltyTooHigh.selector);
        cosmetics.setDefaultRoyalty(studio, 1_001);

        cosmetics.setDefaultRoyalty(treasury, 500);
        (receiver, amount) = cosmetics.royaltyInfo(1, 10_000);
        assertEq(receiver, treasury);
        assertEq(amount, 500);

        cosmetics.setDefaultRoyalty(address(0), 0);
        (receiver, amount) = cosmetics.royaltyInfo(1, 10_000);
        assertEq(receiver, address(0));
        assertEq(amount, 0);

        cosmetics.setURI("https://lexigotchi.fun/api/cosmetic/{id}?v=2");
        assertEq(cosmetics.uri(1), "https://lexigotchi.fun/api/cosmetic/{id}?v=2");

        uint256[] memory ids = new uint256[](2);
        ids[0] = 1;
        ids[1] = 2;
        vm.expectEmit(true, false, false, true, address(cosmetics));
        emit IERC1155.URI("https://lexigotchi.fun/api/cosmetic/{id}?v=2", 1);
        vm.expectEmit(true, false, false, true, address(cosmetics));
        emit IERC1155.URI("https://lexigotchi.fun/api/cosmetic/{id}?v=2", 2);
        cosmetics.refreshMetadata(ids);

        vm.expectEmit(false, false, false, false, address(cosmetics));
        emit Cosmetics.ContractURIUpdated();
        cosmetics.setContractURI("https://lexigotchi.fun/api/collection/cosmetics?v=2");
        assertEq(cosmetics.contractURI(), "https://lexigotchi.fun/api/collection/cosmetics?v=2");
    }

    function test_reentrantRecipientCannotReenterShop() public {
        uint256 id = shop.addItem(5e6, 0, 0, 25, true);
        ReentrantRecipient buyAttacker = new ReentrantRecipient(shop, false);
        ReentrantRecipient sweepAttacker = new ReentrantRecipient(shop, true);

        vm.startPrank(alice);
        shop.buy(id, address(buyAttacker), 0);
        shop.buy(id, address(sweepAttacker), 0);
        vm.stopPrank();

        assertEq(buyAttacker.caughtSelector(), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(sweepAttacker.caughtSelector(), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(cosmetics.balanceOf(address(buyAttacker), id), 1);
        assertEq(cosmetics.balanceOf(address(sweepAttacker), id), 1);
    }

    function test_nonReceiverRecipientRevertsWholeBuyAtomically() public {
        uint256 id = shop.addItem(5e6, 0, 0, 25, true);
        NonReceiver bad = new NonReceiver();
        uint256 aliceBefore = usdc.balanceOf(alice);

        vm.prank(alice);
        vm.expectRevert();
        shop.buy(id, address(bad), 0);

        assertEq(usdc.balanceOf(alice), aliceBefore, "buyer keeps USDC when mint reverts");
        assertEq(shop.item(id).sold, 0, "sold counter does not increment");
    }
}
