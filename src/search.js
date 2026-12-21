import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
puppeteer.use(StealthPlugin());

import questions from './questions.json' with { type: 'json' };
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from './logger.js';

console.log = logger;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
    path: path.join(__dirname, '../.env'),
    override: true
});
const ENV = process.env.ENV || 'production';

const CHROMIUM_PATH = process.env.CHROMIUM_PATH || '/usr/bin/chromium-browser';

const numberFromEnv = (name, fallback) => {
    const rawValue = process.env[name];
    if (rawValue === undefined || rawValue.trim() === '') {
        return fallback;
    }

    const value = Number(rawValue);
    if (!Number.isFinite(value)) {
        throw new Error(`${name} must be a valid number.`);
    }

    return value;
};

const MIN_SEARCH_DELAY_SEC = numberFromEnv('MIN_SEARCH_DELAY_SEC', 16);
const MAX_SEARCH_DELAY_SEC = numberFromEnv('MAX_SEARCH_DELAY_SEC', 21);
const MAX_POINTS_PER_ITERATION = numberFromEnv('MAX_POINTS_PER_ITERATION', 15);
const POINTS_PER_SEARCH = numberFromEnv('POINTS_PER_SEARCH', 5);
const RANDOM_MAX_SEARCHES_OFFSET = numberFromEnv('RANDOM_MAX_SEARCHES_OFFSET', 1);
const SEARCH_WAIT_SEC_DEV = numberFromEnv('SEARCH_WAIT_SEC_DEV', 1);
const NAVIGATION_TIMEOUT_MS = numberFromEnv('NAVIGATION_TIMEOUT_MS', 60000);
const NAVIGATION_RETRY_COUNT = numberFromEnv('NAVIGATION_RETRY_COUNT', 2);

if (MIN_SEARCH_DELAY_SEC > MAX_SEARCH_DELAY_SEC) {
    throw new Error('MIN_SEARCH_DELAY_SEC must be less than or equal to MAX_SEARCH_DELAY_SEC.');
}

if (MAX_POINTS_PER_ITERATION < POINTS_PER_SEARCH || POINTS_PER_SEARCH <= 0 ||
    RANDOM_MAX_SEARCHES_OFFSET < 0 || !Number.isInteger(RANDOM_MAX_SEARCHES_OFFSET) ||
    !Number.isInteger(NAVIGATION_TIMEOUT_MS) || NAVIGATION_TIMEOUT_MS <= 0 ||
    !Number.isInteger(NAVIGATION_RETRY_COUNT) || NAVIGATION_RETRY_COUNT < 0) {
    throw new Error('Search and navigation settings are invalid.');
}

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

const isTimeoutError = error =>
    error?.name === 'TimeoutError' ||
    /timed?\s*out|timeout/i.test(error?.message || '');

const navigateWithRetry = async (browser, url, options = {}) => {
    let lastError;

    for (let attempt = 0; attempt <= NAVIGATION_RETRY_COUNT; attempt++) {
        const page = await browser.newPage();

        try {
            await page.goto(url, {
                ...options,
                timeout: NAVIGATION_TIMEOUT_MS
            });
            return page;
        } catch (error) {
            lastError = error;
            await page.close().catch(closeError => {
                console.error(`Failed to close page after navigation error: ${closeError.message}`);
            });

            if (!isTimeoutError(error) || attempt === NAVIGATION_RETRY_COUNT) {
                throw error;
            }

            console.log(
                `Navigation timed out (attempt ${attempt + 1}/${NAVIGATION_RETRY_COUNT + 1}); retrying...`
            );
            await sleep(1000 * (attempt + 1));
        }
    }

    throw lastError;
};

const parsePointsValue = (value) => {
    const match = value.match(/\d[\d,]*/);
    if (!match) {
        throw new Error(`Could not find a points total in the Rewards dashboard text: "${value}"`);
    }

    const points = Number(match[0].replace(/,/g, ''));
    if (!Number.isSafeInteger(points)) {
        throw new Error(`Rewards dashboard returned an invalid points total: "${value}"`);
    }

    return points;
};

export default async (iterationCount, maxIteration, isBrowser = false, isCheckPoints = false) => {
    let browser;
    try {
        browser = await puppeteer.launch({
            executablePath: `${CHROMIUM_PATH}`,
            headless: false,
            userDataDir: './puppeteer-data', // persistent profile
            args: ['--no-sandbox', '--disable-dev-shm-usage', `--window-size=600,400`],
        });

        if (isBrowser) {
            return;
        }

        if (isCheckPoints) {
            const page = await navigateWithRetry(
                browser,
                `https://rewards.bing.com/dashboard`,
                { waitUntil: 'networkidle2' }
            );
            const pointsText = await page.$$eval(
                'p.text-pageHeader',
                els => {
                    const values = els
                        .map(el => (el.textContent || '').replace(/\s+/g, ' ').trim())
                        .filter(Boolean);

                    return values.find(value => /\d/.test(value)) || '';
                }
            );
            return parsePointsValue(pointsText);
        }

        async function startSearch(initialSearchNo, maxSearchNo) {

            if (initialSearchNo === maxSearchNo) {
                return;
            }

            console.log(`\n 🔎 Search No.${initialSearchNo + 1}`);

            if (questions.length === 0) {
                throw new Error('No search terms are configured in questions.json.');
            }

            const randomWord = questions[Math.floor(Math.random() * questions.length)];
            const page = await navigateWithRetry(
                browser,
                `https://www.bing.com/search?q=${encodeURIComponent(randomWord)}&form=QBLH&sp=-1&lq=0&pq=ssd&sc=12-3&qs=n`,
                { waitUntil: 'domcontentloaded' }
            );

            const random = (min, max) =>
                Math.floor(Math.random() * (max - min + 1)) + min;

            const slowScroll = async (duration = 3000) => {
                const start = Date.now();

                while (Date.now() - start < duration) {
                    const direction = Math.random() < 0.5 ? 1 : -1;
                    const distance = random(150, 450);

                    await page.evaluate((distance) => {
                        window.scrollBy({
                            top: distance,
                            behavior: 'smooth'
                        });
                    }, direction * distance);

                    await sleep(random(600, 1200));
                }
            };


            // Find a random search result
            const links = await page.$$('li.b_algo h2 a');

            if (links.length > 0) {
                const randomIndex = Math.floor(Math.random() * links.length);
                const link = links[randomIndex];

                // Slowly scroll around before clicking
                await slowScroll(random(3000, 5000));

                // Bring selected result into view
                await link.scrollIntoViewIfNeeded();

                // Wait randomly between 3 and 6 seconds
                await sleep(random(3000, 6000));

                // Click
                await link.click({ delay: 100 });

                // Give the new page time to load
                await sleep(random(3000, 4000));

                // Slowly scroll around on the clicked page
                await slowScroll(random(3000, 5000));


            }
            let random_wait;
            if (ENV === "production") {
                random_wait = Math.round((Math.random() * (MAX_SEARCH_DELAY_SEC - MIN_SEARCH_DELAY_SEC)) + MIN_SEARCH_DELAY_SEC); // in seconds
            } else {
                random_wait = SEARCH_WAIT_SEC_DEV; // in seconds for faster testing
            }
            console.log(`   ⌛ Waiting for ${Math.trunc(random_wait)} seconds before closing the tab...`);

            await new Promise(resolve => setTimeout(resolve, random_wait * 1000));

            await page.close();

            console.log('   ☑️  Search Completed - tab closed.');

            if (initialSearchNo + 1 < maxSearchNo) {
                console.log('\nWaiting a bit before next search...');
                await new Promise(resolve => setTimeout(resolve, ((Math.random() * 3 + 1) * 1000)));
            } else {
                console.log('\nAll searches completed. Exiting...\n');
            }

            initialSearchNo++;

            await startSearch(initialSearchNo, maxSearchNo);

        }
        if (iterationCount && iterationCount <= 1) {
            console.log(`\nPlatform - Desktop Browser\n`);
        }
        await new Promise(resolve => setTimeout(resolve, 1000));

        const maxSearches = Math.floor(MAX_POINTS_PER_ITERATION / POINTS_PER_SEARCH) + RANDOM_MAX_SEARCHES_OFFSET;
        const minSearches = Math.floor(MAX_POINTS_PER_ITERATION / POINTS_PER_SEARCH);
        const maxSearchesRandom = Math.round((Math.random() * (maxSearches - minSearches)) + minSearches);

        console.log(`✅ Starting searches ♾️  Iteration - ${iterationCount} of ${maxIteration} (Max Searches: ${maxSearchesRandom})`);

        await startSearch(0, maxSearchesRandom);


    } catch (error) {
        console.error(error);
        throw error;
    } finally {
        if (browser && !isBrowser) {
            await browser.close();
        }
    }
};
