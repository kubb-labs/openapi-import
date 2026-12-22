---
'openapi-import': patch
---

Show the real error for a broken spec. A spec cut off at the end or an empty spec no longer fails with TS18069, and a file that holds only text is no longer read as a path to another spec.
