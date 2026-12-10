export const evidenceVaultAbi = [
  {
    type: "function",
    name: "publishItem",
    stateMutability: "nonpayable",
    inputs: [
      { name: "evidenceHash", type: "bytes32" },
      { name: "thesisHash", type: "bytes32" },
      { name: "morseEntryId", type: "string" },
      { name: "walrusBlobId", type: "string" },
      { name: "unlockPrice6", type: "uint64" },
      { name: "title", type: "string" },
    ],
    outputs: [{ name: "itemId", type: "uint256" }],
  },
  {
    type: "function",
    name: "unlockThesis",
    stateMutability: "nonpayable",
    inputs: [{ name: "itemId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "setItemActive",
    stateMutability: "nonpayable",
    inputs: [
      { name: "itemId", type: "uint256" },
      { name: "active", type: "bool" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getItem",
    stateMutability: "view",
    inputs: [{ name: "itemId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "creator", type: "address" },
          { name: "evidenceHash", type: "bytes32" },
          { name: "thesisHash", type: "bytes32" },
          { name: "unlockPrice6", type: "uint64" },
          { name: "publishedAt", type: "uint64" },
          { name: "unlockCount", type: "uint32" },
          { name: "active", type: "bool" },
          { name: "morseEntryId", type: "string" },
          { name: "walrusBlobId", type: "string" },
          { name: "title", type: "string" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "isUnlocked",
    stateMutability: "view",
    inputs: [
      { name: "itemId", type: "uint256" },
      { name: "account", type: "address" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "itemCount",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "usdc",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "event",
    name: "ItemPublished",
    inputs: [
      { name: "itemId", type: "uint256", indexed: true },
      { name: "creator", type: "address", indexed: true },
      { name: "evidenceHash", type: "bytes32", indexed: false },
      { name: "thesisHash", type: "bytes32", indexed: false },
      { name: "morseEntryId", type: "string", indexed: false },
      { name: "walrusBlobId", type: "string", indexed: false },
      { name: "unlockPrice6", type: "uint64", indexed: false },
      { name: "title", type: "string", indexed: false },
    ],
  },
  {
    type: "event",
    name: "ThesisUnlocked",
    inputs: [
      { name: "itemId", type: "uint256", indexed: true },
      { name: "buyer", type: "address", indexed: true },
      { name: "creator", type: "address", indexed: true },
      { name: "price6", type: "uint64", indexed: false },
    ],
  },
  {
    type: "event",
    name: "ItemStatusChanged",
    inputs: [
      { name: "itemId", type: "uint256", indexed: true },
      { name: "active", type: "bool", indexed: false },
    ],
  },
] as const;

export const erc20Abi = [
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
] as const;
