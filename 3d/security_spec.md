# Velt Firestore Security Specification

## 1. Data Invariants

1. **User Profile Ownership**: `/users/{userId}` can only be read, created, or updated by the verified authenticated user matching `userId`.
2. **Owner-Scoped Subcollections**: `/users/{userId}/likes/{trackId}`, `/users/{userId}/follows/{artistId}`, `/users/{userId}/eqPresets/{presetId}`, and `/users/{userId}/svgCovers/{coverId}` strictly require `request.auth.uid == userId` and `ownerId == request.auth.uid`.
3. **Playlist Ownership & Bounds**: `/playlists/{playlistId}` can only be read, listed, created, updated, or deleted when `ownerId == request.auth.uid`. `trackIds` is strictly bounded to at most 50 entries.
4. **Strict Keys & Types**: Every write checks exact allowed keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), strict string `.size()` bounds, hex accent format (`^#[0-9a-fA-F]{6}$`), and enum allowlists for `roomMode`.
5. **Immutable Identity & Timestamps**: `ownerId`, `uid`, and `createdAt` cannot change after creation. `createdAt` and `updatedAt` must equal `request.time`.

## 2. Dirty Dozen Adversarial Payloads (Must All Yield PERMISSION_DENIED)

1. Unauthenticated read of `/playlists/pl_1`.
2. Cross-user read of `/users/otherUser`.
3. Spoofed `ownerId` on playlist creation (`ownerId: "victimUid"`).
4. Shadow field injection (`isAdmin: true`) on `/users/{uid}` create.
5. Unverified email (`email_verified: false`) creating a playlist.
6. Client-forged timestamp (`createdAt: "2020-01-01T00:00:00Z"`) on playlist create.
7. Oversized playlist title (500 characters > 80 max).
8. Oversized `trackIds` array (51 items > 50 max).
9. Invalid `accentHex` string (`"not-a-color"`) on playlist update.
10. Invalid `roomMode` (`"cathedral"`) on EQ preset create.
11. Poisoned 200-char document ID (`playlists/{200chars}`) on create.
12. Unfiltered `list` query against `/playlists` without `where('ownerId', '==', uid)`.
