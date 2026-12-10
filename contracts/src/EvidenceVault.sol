// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title EvidenceVault
/// @notice Public commitments for evidence-backed research items. Each item
///         commits to the keccak256 hash of the exact bytes stored on Walrus,
///         the hash of the gated thesis, and the storage pointers.
/// @dev    Immutable, no owner, no proxy. USDC is handled through the
///         6-decimal ERC-20 interface on Arc.
contract EvidenceVault {
    struct Item {
        address creator;
        bytes32 evidenceHash;
        bytes32 thesisHash;
        uint64 unlockPrice6;
        uint64 publishedAt;
        uint32 unlockCount;
        bool active;
        string morseEntryId;
        string walrusBlobId;
        string title;
    }

    IERC20 public immutable usdc;
    uint256 public itemCount;

    mapping(uint256 => Item) private _items;
    mapping(uint256 => mapping(address => bool)) public unlockedBy;

    event ItemPublished(
        uint256 indexed itemId,
        address indexed creator,
        bytes32 evidenceHash,
        bytes32 thesisHash,
        string morseEntryId,
        string walrusBlobId,
        uint64 unlockPrice6,
        string title
    );

    event ThesisUnlocked(
        uint256 indexed itemId,
        address indexed buyer,
        address indexed creator,
        uint64 price6
    );

    event ItemStatusChanged(uint256 indexed itemId, bool active);

    error E_USDC();
    error E_EVIDENCE_HASH();
    error E_THESIS_HASH();
    error E_ENTRY_ID();
    error E_BLOB_ID();
    error E_PRICE();
    error E_TITLE();
    error E_NOT_FOUND();
    error E_INACTIVE();
    error E_ALREADY_UNLOCKED();
    error E_TRANSFER_FAILED();
    error E_SHORT_PAYMENT();
    error E_NOT_CREATOR();

    uint256 private constant MAX_PRICE6 = 1_000_000_000; // 1,000 USDC

    constructor(address usdc_) {
        if (usdc_ == address(0)) revert E_USDC();
        usdc = IERC20(usdc_);
    }

    /// @notice Publish a new evidence item.
    function publishItem(
        bytes32 evidenceHash,
        bytes32 thesisHash,
        string calldata morseEntryId,
        string calldata walrusBlobId,
        uint64 unlockPrice6,
        string calldata title
    ) external returns (uint256 itemId) {
        if (evidenceHash == bytes32(0)) revert E_EVIDENCE_HASH();
        if (thesisHash == bytes32(0)) revert E_THESIS_HASH();
        if (bytes(morseEntryId).length == 0 || bytes(morseEntryId).length > 20) revert E_ENTRY_ID();
        if (bytes(walrusBlobId).length != 43) revert E_BLOB_ID();
        if (unlockPrice6 == 0 || unlockPrice6 > MAX_PRICE6) revert E_PRICE();
        if (bytes(title).length == 0 || bytes(title).length > 120) revert E_TITLE();

        itemId = ++itemCount;

        Item storage item = _items[itemId];
        item.creator = msg.sender;
        item.evidenceHash = evidenceHash;
        item.thesisHash = thesisHash;
        item.unlockPrice6 = unlockPrice6;
        item.publishedAt = uint64(block.timestamp);
        item.active = true;
        item.morseEntryId = morseEntryId;
        item.walrusBlobId = walrusBlobId;
        item.title = title;

        emit ItemPublished(
            itemId,
            msg.sender,
            evidenceHash,
            thesisHash,
            morseEntryId,
            walrusBlobId,
            unlockPrice6,
            title
        );
    }

    /// @notice Pay the creator in USDC and record the buyer's unlock.
    function unlockThesis(uint256 itemId) external {
        Item storage item = _items[itemId];
        if (item.creator == address(0)) revert E_NOT_FOUND();
        if (!item.active) revert E_INACTIVE();
        if (unlockedBy[itemId][msg.sender]) revert E_ALREADY_UNLOCKED();

        uint64 price = item.unlockPrice6;
        address creator = item.creator;

        // Effects before interaction.
        unlockedBy[itemId][msg.sender] = true;
        item.unlockCount += 1;

        uint256 before = usdc.balanceOf(creator);
        bool ok = usdc.transferFrom(msg.sender, creator, price);
        if (!ok) revert E_TRANSFER_FAILED();
        uint256 afterBalance = usdc.balanceOf(creator);
        if (afterBalance - before != price) revert E_SHORT_PAYMENT();

        emit ThesisUnlocked(itemId, msg.sender, creator, price);
    }

    function setItemActive(uint256 itemId, bool active) external {
        Item storage item = _items[itemId];
        if (item.creator == address(0)) revert E_NOT_FOUND();
        if (item.creator != msg.sender) revert E_NOT_CREATOR();
        item.active = active;
        emit ItemStatusChanged(itemId, active);
    }

    function getItem(uint256 itemId) external view returns (Item memory) {
        return _items[itemId];
    }

    function isUnlocked(uint256 itemId, address account) external view returns (bool) {
        return unlockedBy[itemId][account];
    }
}

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);

    function balanceOf(address account) external view returns (uint256);
}
