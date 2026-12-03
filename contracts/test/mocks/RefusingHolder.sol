// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @dev A holder contract that takes lowercase letters (ids 0 to 25) and refuses every UPPERCASE one
///      (26 and up), so each successful roll reveal of its letters reverts in its ERC-1155 hook. The
///      fourteenth audit pass's `relayer-gas-drain` attacker, for scripts/round-relay-fork-check.ts:
///      the relayer must never pay twice for a reveal that can't land. Its deployer drives it
///      through `exec` (approve $WORD, commit rolls), as the attacker's own code would.
contract RefusingHolder {
    address private immutable deployer = msg.sender;

    function exec(address target, bytes calldata data) external returns (bytes memory) {
        require(msg.sender == deployer, "not the deployer");
        (bool ok, bytes memory ret) = target.call(data);
        if (!ok) {
            assembly {
                revert(add(ret, 32), mload(ret))
            }
        }
        return ret;
    }

    function onERC1155Received(address, address, uint256 id, uint256, bytes calldata) external pure returns (bytes4) {
        require(id < 26, "no uppercase");
        return this.onERC1155Received.selector;
    }

    function onERC1155BatchReceived(address, address, uint256[] calldata ids, uint256[] calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        for (uint256 i; i < ids.length; i++) {
            require(ids[i] < 26, "no uppercase");
        }
        return this.onERC1155BatchReceived.selector;
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == 0x4e2312e0 || interfaceId == 0x01ffc9a7; // ERC1155Receiver, ERC165
    }
}
