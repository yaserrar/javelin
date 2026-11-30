#!/bin/sh
# Type-checks lesson files against the schema without the rest of the app:
#   sh scripts/check-lesson-types.sh src/content/lessons/java/records.ts [more files]
exec npx tsc --ignoreConfig --noEmit --strict --skipLibCheck --target es2022 --module esnext --moduleResolution bundler "$@"
