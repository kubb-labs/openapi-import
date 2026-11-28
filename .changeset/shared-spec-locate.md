---
'openapi-import': patch
---

Find spec keys with the `locate` of the adapter the build runs with, the same lookup Kubb and Kubb Studio use, so openapi-import works with any adapter that has `locate`. With a Kubb release that has kubb-labs/kubb#4826, enum objects of a schema that mixes `oneOf` with `properties`, such as `petStatusEnum`, now link to their key in the spec.
