---
'openapi-import': patch
---

Find spec keys with `@kubb/adapter-oas`'s `locate`, the same lookup Kubb and Kubb Studio use. With a Kubb release that has kubb-labs/kubb#4826, enum objects of a schema that mixes `oneOf` with `properties`, such as `petStatusEnum`, now link to their key in the spec.
