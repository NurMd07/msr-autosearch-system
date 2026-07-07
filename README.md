## Environment Variables

Create a `.env` file in the project root using the following example:

```env
ENV=production
DEBUG=true

TOTAL_ITERATION_DEV=2
SEARCH_WAIT_SEC_DEV=5

MAX_MOBILE_POINTS=120
MAX_PC_POINTS=180
MAX_POINTS_PER_ITERATION=15

DELAY_MIN=15
DELAY_MAX=18

MIN_SEARCH_DELAY_SEC=15
MAX_SEARCH_DELAY_SEC=20

POINTS_PER_SEARCH=5

RANDOM_MAX_SEARCHES_OFFSET=1
RANDOM_TOTAL_ITERATIONS_OFFSET=3
MAX_DELAY_BEFORE_NEXT_SEARCH_SEC=3

PORT=8000
HOST=localhost

MSR_ID=yourmail@gmail.com
CHROMIUM_PATH=/usr/bin/chromium
```

> **Note**
>
> - Replace `MSR_ID` with your Microsoft account email.
> - Update `CHROMIUM_PATH` to match the Chromium/Chrome executable on your system.
