import search from './search.js';
import moment from 'moment-timezone';


import axios from "axios";
import argvParser from 'minimist';
const argv = argvParser(process.argv.slice(2));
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
const isBrowser = 'browser' in argv;


const HOST = process.env.HOST || 'localhost';

if (isBrowser) {
    console.log(`\n🚀 Running in Browser Mode - Desktop\n`);
    await search( 0, 0, isBrowser);
} else {

    console.log(`Environment: ${process.env.ENV}`);

    // Env variables
    const ENV = process.env.ENV || 'production';
    const DEBUG = process.env.DEBUG === 'true' || false;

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

    const TOTAL_ITERATION_DEV = numberFromEnv('TOTAL_ITERATION_DEV', null);

    const MAX_PC_POINTS = numberFromEnv('MAX_PC_POINTS', 200);
    const DELAY_MIN = numberFromEnv('DELAY_MIN', 17);
    const DELAY_MAX = numberFromEnv('DELAY_MAX', 21);
    const MAX_POINTS_PER_ITERATION = numberFromEnv('MAX_POINTS_PER_ITERATION', 15);
    const POINTS_PER_SEARCH = numberFromEnv('POINTS_PER_SEARCH', 5);
    const RANDOM_MAX_SEARCHES_OFFSET = numberFromEnv('RANDOM_MAX_SEARCHES_OFFSET', 1);
    const RANDOM_TOTAL_ITERATIONS_OFFSET = numberFromEnv('RANDOM_TOTAL_ITERATIONS_OFFSET', 2);
    const MAX_SEARCH_DELAY_SEC = numberFromEnv('MAX_SEARCH_DELAY_SEC', 21);

    const tz = "America/New_York";
    const currentTime = moment().tz(tz).valueOf();

    // Today 4 AM
    let next4AM = moment().tz(tz).startOf('day').add(4, 'hours').valueOf();

    // If current time is already past 4 AM, move to tomorrow 4 AM
    if (currentTime >= next4AM) {
        next4AM = moment(next4AM).add(1, 'day').valueOf();
    }

    const resetTime = next4AM;

    if (MAX_PC_POINTS <= 0 || MAX_POINTS_PER_ITERATION < POINTS_PER_SEARCH || POINTS_PER_SEARCH <= 0 ||
        DELAY_MIN < 0 || DELAY_MAX < DELAY_MIN || RANDOM_MAX_SEARCHES_OFFSET < 0 ||
        RANDOM_TOTAL_ITERATIONS_OFFSET < 0 || MAX_SEARCH_DELAY_SEC < 0 ||
        !Number.isInteger(RANDOM_MAX_SEARCHES_OFFSET) || !Number.isInteger(RANDOM_TOTAL_ITERATIONS_OFFSET) ||
        (TOTAL_ITERATION_DEV !== null && (!Number.isInteger(TOTAL_ITERATION_DEV) || TOTAL_ITERATION_DEV <= 0))) {
        throw new Error("Scheduler point, delay, and random offset settings are invalid.");
    }

    const minimumIterations = Math.ceil(MAX_PC_POINTS / MAX_POINTS_PER_ITERATION);
    const maximumIterations = minimumIterations + RANDOM_TOTAL_ITERATIONS_OFFSET;

    const maxSearches = Math.floor(MAX_POINTS_PER_ITERATION / POINTS_PER_SEARCH) + RANDOM_MAX_SEARCHES_OFFSET;
    const estimatedSearchSeconds = MAX_SEARCH_DELAY_SEC + 60;
    const completionTime = (
        maximumIterations * maxSearches * estimatedSearchSeconds +
        Math.max(0, maximumIterations - 1) * DELAY_MAX * 60
    ) * 1000;

    let randomTime1;
 
    function calTotalIterations() {
        return minimumIterations + Math.floor(Math.random() * (RANDOM_TOTAL_ITERATIONS_OFFSET + 1));
    }

    async function startSearches(randomTime1) {
       
        const runSearches = async (totalIteration) => {
            for (let i = 0; i < totalIteration; i++) {
                await search( i + 1, totalIteration);
                let delay;
                if (ENV === "development") {
                    delay = 1 // in minutes
                } else {
                    delay = DELAY_MIN + Math.floor(Math.random() * (DELAY_MAX - DELAY_MIN + 1)) // in minutes
                }
                if (i !== totalIteration - 1) {
                    console.log(`\n⏳ Waiting for ${delay} minutes before next iteration...\n`);
                    await new Promise(resolve => setTimeout(resolve, delay * 60 * 1000));
                }
            }

            console.log(`\n✅ All iterations completed for Desktop searches.\n`);
            await axios.post(`http://${HOST}:8000/data`, {
                progress1: { randomTime1Running: false, randomTime1Completed: true, randomTime1 }
            }).catch((err) => {
                console.error("Error sending first run data to app:", err.message);
            });
        };

        if (ENV === "production" || DEBUG === true) {

            console.log("\n=== Search Schedule Details ===\n");

            console.log("Current Time:", moment(currentTime).tz("America/New_York").format("dddd, h:mm A"));
            console.log("Reset Time:", moment(resetTime).tz("America/New_York").format("dddd, h:mm A"));
            console.log("\nEstimated Completion Time:", Math.ceil(completionTime / (60 * 1000)), "minutes\n");
            console.log("Random Search Time 1:", moment(randomTime1).tz("America/New_York").format("dddd, h:mm A"));
          
            console.log("Time left for Random Search 1️⃣:", Math.ceil((randomTime1 - currentTime) / 1000 / 60 / 60), "hours from now");
           
            console.log("Time left until reset:", Math.ceil((resetTime - currentTime) / 1000 / 60 / 60), "hours from now");
            console.log("\n================================");

            await axios.post(`http://${HOST}:8000/data`, { schedule: { resetTime: resetTime, completionTime: completionTime, randomTime1: randomTime1 } }).catch((err) => {
                console.error("Error sending first run data to app:", err.message);
            });
        }

        if (ENV === "development") {
            const totalIteration1 = TOTAL_ITERATION_DEV || calTotalIterations();
            await axios.post(`http://${HOST}:8000/data`, { progress1: { randomTime1Running: true, randomTime1Completed: false} }).catch((err) => {
                console.error("Error sending first run data to app:", err.message);
            });
            try {
                await runSearches(totalIteration1);
            } catch (error) {
                console.error(`Scheduled searches failed: ${error.message}`);
                await axios.post(`http://${HOST}:8000/data`, {
                    progress1: { randomTime1Running: false, randomTime1Completed: false }
                }).catch((err) => {
                    console.error("Error sending failed search status to app:", err.message);
                });
            }

        } else {
            setTimeout(() => {
                void (async () => {
                    const totalIteration = calTotalIterations();
                    await axios.post(`http://${HOST}:8000/data`, { progress1: { randomTime1Running: true, randomTime1Completed: false } }).catch((err) => {
                        console.error("Error sending first run data to app:", err.message);
                    });
                    try {
                        await runSearches(totalIteration);
                    } catch (error) {
                        console.error(`Scheduled searches failed: ${error.message}`);
                        await axios.post(`http://${HOST}:8000/data`, {
                            progress1: { randomTime1Running: false, randomTime1Completed: false }
                        }).catch((err) => {
                            console.error("Error sending failed search status to app:", err.message);
                        });
                    }
                })();
            }, Math.max(0, randomTime1 - currentTime));
        }
    }

    if (resetTime - completionTime >= currentTime) {
        const latestStartTime = resetTime - completionTime;
        randomTime1 = currentTime + Math.floor(Math.random() * (latestStartTime - currentTime + 1));
        void startSearches(randomTime1).catch((error) => {
            console.error(`Unable to prepare scheduled searches: ${error.message}`);
        });
    } else {
        console.log("Not enough time to complete before reset.");
    }

}