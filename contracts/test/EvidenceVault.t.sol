// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {EvidenceVault} from "../src/EvidenceVault.sol";
import {MockUSDC} from "./MockUSDC.sol";

contract ReentrantBuyer {
    EvidenceVault public vault;
    uint256 public itemId;
    bool public reentered;

    constructor(EvidenceVault vault_, uint256 itemId_) {
        vault = vault_;
        itemId = itemId_;
    }

    function attack() external {
        vault.unlockThesis(itemId);
    }

    function onTransfer() external {
        if (!reentered) {
            reentered = true;
            vault.unlockThesis(itemId);
        }
    }
}

contract EvidenceVaultTest is Test {
    EvidenceVault internal vault;
    MockUSDC internal usdc;

    address internal creator = address(0xC0FFEE);
    address internal buyer = address(0xB0B);
    address internal stranger = address(0xBAD);

    bytes32 internal constant EVIDENCE_HASH = keccak256("evidence-bytes");
    bytes32 internal constant THESIS_HASH = keccak256("thesis-body");
    string internal constant ENTRY_ID = "0";
    string internal constant BLOB_ID = "9PDdpCAOEqXYQER9ixsnsGR9Rz3K4iVP1TlZDAf0tec";
    uint64 internal constant PRICE = 250_000; // 0.25 USDC
    string internal constant TITLE = "Arc USDC volume is double-reported at the log layer";

    function setUp() public {
        usdc = new MockUSDC();
        vault = new EvidenceVault(address(usdc));
        usdc.mint(buyer, 2_000_000_000);
        vm.prank(buyer);
        usdc.approve(address(vault), type(uint256).max);
    }

    function _publish() internal returns (uint256) {
        vm.prank(creator);
        return vault.publishItem(EVIDENCE_HASH, THESIS_HASH, ENTRY_ID, BLOB_ID, PRICE, TITLE);
    }

    function testPublishStoresEveryField() public {
        uint256 id = _publish();
        assertEq(id, 1);
        assertEq(vault.itemCount(), 1);

        EvidenceVault.Item memory item = vault.getItem(id);
        assertEq(item.creator, creator);
        assertEq(item.evidenceHash, EVIDENCE_HASH);
        assertEq(item.thesisHash, THESIS_HASH);
        assertEq(item.unlockPrice6, PRICE);
        assertEq(item.publishedAt, uint64(block.timestamp));
        assertEq(item.unlockCount, 0);
        assertTrue(item.active);
        assertEq(item.morseEntryId, ENTRY_ID);
        assertEq(item.walrusBlobId, BLOB_ID);
        assertEq(item.title, TITLE);
    }

    function testPublishEmitsCommitments() public {
        vm.expectEmit(true, true, false, true, address(vault));
        emit EvidenceVault.ItemPublished(
            1, creator, EVIDENCE_HASH, THESIS_HASH, ENTRY_ID, BLOB_ID, PRICE, TITLE
        );
        _publish();
    }

    function testPublishRejectsZeroEvidenceHash() public {
        vm.prank(creator);
        vm.expectRevert(EvidenceVault.E_EVIDENCE_HASH.selector);
        vault.publishItem(bytes32(0), THESIS_HASH, ENTRY_ID, BLOB_ID, PRICE, TITLE);
    }

    function testPublishRejectsZeroThesisHash() public {
        vm.prank(creator);
        vm.expectRevert(EvidenceVault.E_THESIS_HASH.selector);
        vault.publishItem(EVIDENCE_HASH, bytes32(0), ENTRY_ID, BLOB_ID, PRICE, TITLE);
    }

    function testPublishRejectsBadEntryId() public {
        vm.prank(creator);
        vm.expectRevert(EvidenceVault.E_ENTRY_ID.selector);
        vault.publishItem(EVIDENCE_HASH, THESIS_HASH, "", BLOB_ID, PRICE, TITLE);
    }

    function testPublishRejectsBadBlobIdLength() public {
        vm.prank(creator);
        vm.expectRevert(EvidenceVault.E_BLOB_ID.selector);
        vault.publishItem(EVIDENCE_HASH, THESIS_HASH, ENTRY_ID, "too-short", PRICE, TITLE);
    }

    function testPublishRejectsZeroPrice() public {
        vm.prank(creator);
        vm.expectRevert(EvidenceVault.E_PRICE.selector);
        vault.publishItem(EVIDENCE_HASH, THESIS_HASH, ENTRY_ID, BLOB_ID, 0, TITLE);
    }

    function testPublishRejectsOversizedPrice() public {
        vm.prank(creator);
        vm.expectRevert(EvidenceVault.E_PRICE.selector);
        vault.publishItem(EVIDENCE_HASH, THESIS_HASH, ENTRY_ID, BLOB_ID, 1_000_000_001, TITLE);
    }

    function testPublishRejectsEmptyTitle() public {
        vm.prank(creator);
        vm.expectRevert(EvidenceVault.E_TITLE.selector);
        vault.publishItem(EVIDENCE_HASH, THESIS_HASH, ENTRY_ID, BLOB_ID, PRICE, "");
    }

    function testUnlockTransfersExactPriceAndRecords() public {
        uint256 id = _publish();
        uint256 before = usdc.balanceOf(buyer);

        vm.prank(buyer);
        vault.unlockThesis(id);

        assertEq(usdc.balanceOf(buyer), before - PRICE);
        assertEq(usdc.balanceOf(creator), PRICE);
        assertTrue(vault.isUnlocked(id, buyer));
        assertEq(vault.getItem(id).unlockCount, 1);
    }

    function testUnlockEmits() public {
        uint256 id = _publish();
        vm.expectEmit(true, true, true, true, address(vault));
        emit EvidenceVault.ThesisUnlocked(id, buyer, creator, PRICE);
        vm.prank(buyer);
        vault.unlockThesis(id);
    }

    function testSecondUnlockReverts() public {
        uint256 id = _publish();
        vm.prank(buyer);
        vault.unlockThesis(id);

        vm.prank(buyer);
        vm.expectRevert(EvidenceVault.E_ALREADY_UNLOCKED.selector);
        vault.unlockThesis(id);
    }

    function testInactiveItemReverts() public {
        uint256 id = _publish();
        vm.prank(creator);
        vault.setItemActive(id, false);

        vm.prank(buyer);
        vm.expectRevert(EvidenceVault.E_INACTIVE.selector);
        vault.unlockThesis(id);
    }

    function testNonCreatorCannotChangeStatus() public {
        uint256 id = _publish();
        vm.prank(stranger);
        vm.expectRevert(EvidenceVault.E_NOT_CREATOR.selector);
        vault.setItemActive(id, false);
    }

    function testUnknownItemReverts() public {
        vm.prank(buyer);
        vm.expectRevert(EvidenceVault.E_NOT_FOUND.selector);
        vault.unlockThesis(99);
    }

    function testFeeOnTransferReverts() public {
        uint256 id = _publish();
        usdc.setFeeOnTransfer(true, 100); // 1%

        vm.prank(buyer);
        vm.expectRevert(EvidenceVault.E_SHORT_PAYMENT.selector);
        vault.unlockThesis(id);

        // Effects were rolled back with the revert.
        assertFalse(vault.isUnlocked(id, buyer));
        assertEq(vault.getItem(id).unlockCount, 0);
    }

    function testReentrancyCannotUnlockTwice() public {
        uint256 id = _publish();
        ReentrantBuyer attacker = new ReentrantBuyer(vault, id);
        usdc.mint(address(attacker), 10_000_000);
        vm.prank(address(attacker));
        usdc.approve(address(vault), type(uint256).max);
        usdc.setTransferCallback(address(attacker));

        vm.expectRevert();
        attacker.attack();

        assertFalse(vault.isUnlocked(id, address(attacker)));
        assertEq(vault.getItem(id).unlockCount, 0);
    }

    function testConstructorRejectsZeroUsdc() public {
        vm.expectRevert(EvidenceVault.E_USDC.selector);
        new EvidenceVault(address(0));
    }

    function testFuzzPublishAndUnlock(uint64 price) public {
        price = uint64(bound(uint256(price), 1, 1_000_000_000));
        vm.prank(creator);
        uint256 id = vault.publishItem(EVIDENCE_HASH, THESIS_HASH, ENTRY_ID, BLOB_ID, price, TITLE);

        vm.prank(buyer);
        vault.unlockThesis(id);

        assertEq(usdc.balanceOf(creator), price);
        assertTrue(vault.isUnlocked(id, buyer));
    }
}
