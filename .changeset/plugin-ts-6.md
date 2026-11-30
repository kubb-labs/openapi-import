---
'openapi-import': patch
---

Update `@kubb/plugin-ts` to 6.0.4. Property comments in the imported types no longer end with `@type`.

```diff
   /**
    * @example 10
-   * @type integer | undefined
    */
   id?: bigint
```
