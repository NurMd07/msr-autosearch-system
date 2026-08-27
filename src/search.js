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

const MIN_SEARCH_DELAY_SEC = Number(process.env.MIN_SEARCH_DELAY_SEC) || 16;
const MAX_SEARCH_DELAY_SEC = Number(process.env.MAX_SEARCH_DELAY_SEC) || 21;
const MAX_POINTS_PER_ITERATION = Number(process.env.MAX_POINTS_PER_ITERATION) || 15;
const POINTS_PER_SEARCH = Number(process.env.POINTS_PER_SEARCH) || 5;
const RANDOM_MAX_SEARCHES_OFFSET = Number(process.env.RANDOM_MAX_SEARCHES_OFFSET) || 1;
const SEARCH_WAIT_SEC_DEV = Number(process.env.SEARCH_WAIT_SEC_DEV) || 1;



export default async (iterationCount, maxIteration, isBrowser = false, isCheckPoints = false) => {
    let browser;
    try {
        browser = await puppeteer.launch({
            executablePath: `${CHROMIUM_PATH}`,
            headless: false,
            userDataDir: './puppeteer-data', // persistent profile
            args: ['--no-sandbox', '--disable-dev-shm-usage', `--window-size=600,400`],
        });

        // Apply to already-open pages (startup)
        const pages = await browser.pages();


        if (isBrowser) {

            return;
        };

        if (isCheckPoints) {
            const page = await browser.newPage();
            await page.goto(`https://rewards.bing.com/dashboard`, { waitUntil: 'networkidle2' });
            const points = await page.$$eval(
                'p.text-pageHeader',
                els => els[1].textContent.trim()
            );
            await browser.close();
            return points;
        }

        async function startSearch(initialSearchNo, maxSearchNo, minDelay, MaxDelay) {

            if (initialSearchNo === maxSearchNo) {
                return;
            }

            console.log(`\n 🔎 Search No.${initialSearchNo + 1}`);

            const page = await browser.newPage();   // open new tab/page

            const random_word = questions[Math.floor(Math.random() * questions.length)];

            await page.goto(`https://www.bing.com/search?q=${random_word}&form=QBLH&sp=-1&lq=0&pq=ssd&sc=12-3&qs=n`, { waitUntil: 'domcontentloaded' });

            const random = (min, max) =>
                Math.floor(Math.random() * (max - min + 1)) + min;

            const sleep = ms =>
                new Promise(resolve => setTimeout(resolve, ms));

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

            await startSearch(initialSearchNo, maxSearchNo, minDelay, MaxDelay);                     // repeat

        }
        if (iterationCount && iterationCount <= 1) {
            console.log(`\nPlatform - Desktop Browser\n`);
        }
        await new Promise(resolve => setTimeout(resolve, 1000));

        const maxSearches = Math.floor(MAX_POINTS_PER_ITERATION / POINTS_PER_SEARCH) + RANDOM_MAX_SEARCHES_OFFSET;
        const minSearches = Math.floor(MAX_POINTS_PER_ITERATION / POINTS_PER_SEARCH);
        const maxSearchesRandom = Math.round((Math.random() * (maxSearches - minSearches)) + minSearches);

        console.log(`✅ Starting searches ♾️  Iteration - ${iterationCount} of ${maxIteration} (Max Searches: ${maxSearchesRandom})`);

        await startSearch(0, maxSearchesRandom, MIN_SEARCH_DELAY_SEC, MAX_SEARCH_DELAY_SEC, iterationCount); // initial search


    } catch (error) {

        console.error(error);
    } finally {
        // This guarantees the browser closes EVEN IF the code above crashes
        if (browser && !isBrowser) {
            await browser.close();
        }
    }
};
