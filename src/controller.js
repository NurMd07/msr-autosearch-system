import moment from "moment-timezone";
import { spawn } from 'child_process';
import path from 'path';
import axios from "axios";
import argvParser from 'minimist';
const argv = argvParser(process.argv.slice(2));
import fs from 'fs';
import dotenv from 'dotenv';
dotenv.config();
import { JSONFilePreset } from 'lowdb/node';

import logger from './logger.js';
import search from './search.js';

console.log = logger;

const isBrowser = 'browser' in argv;


const __dirname = import.meta.dirname;
const schedulerPath = path.join(__dirname, 'scheduler.js');

const HOST = process.env.HOST || 'localhost';
const ENV = process.env.ENV || 'production';
const DEBUG = process.env.DEBUG === 'true' || false;

const logFilePath = path.join(__dirname, "../app.log");

const db = await JSONFilePreset('db.json', { status: {}, schedule: {}, progress1: {}, pointsHistory: [] });
await db.read();
db.data.pointsHistory ||= [];
await db.write();

if (isBrowser) {

    const child = spawn('node', [schedulerPath, ...(isBrowser ? ["--browser","--desktop"] : [])], { stdio: 'inherit' });

    child.on('exit', (code) => {
        console.log(`scheduler.js exited with code ${code}`);
    });

} else {



    if (ENV === "development") {
        console.log("\n🚀 Development mode is ON\n");
        console.log("  ➖ Running in Development mode. Searches will start immediately and short delays.\n");
    } else {
        console.log("\n✅ Production mode is ON\n");
    }

    if (DEBUG === true && ENV !== "production") {
        console.log("⚒️  DEBUG mode is ON\n");
        console.log("  ➖ Production Verbose logging enabled.\n")
    }

    try {

        await axios.post(`http://${HOST}:8000/clear-logs`).catch((err) => {
            console.error("Error clearing logs:", err.message);
        });
        await axios.post(`http://${HOST}:8000/reset-schedule`).catch((err) => {
            console.error("Error resetting schedule:", err.message);
        });

    } catch (err) {
        console.log(err);
    }



    async function runTimes(ENV, DEBUG) {

        const tz = "America/New_York";

        const currentTime = moment().tz(tz).valueOf();

        // Today 4 AM
        let next4AM = moment().tz(tz).startOf('day').add(4, 'hours').valueOf();

        if (currentTime >= next4AM) {
            next4AM = moment(next4AM).add(1, 'day').valueOf();
        }
        if (ENV === "production" || DEBUG === true) {
            console.log("\n=== Controller Scheduler Details ===\n");
            console.log("Current Time: ", moment(currentTime).tz(tz).format("dddd, h:mm A"));
            console.log("Next 4 AM: ", moment(next4AM).tz(tz).format("dddd, h:mm A"));
            console.log("Time until initial Iteration: ", Math.ceil((next4AM - currentTime) / 1000 / 60 / 60), "hours");
            console.log("\n================================\n");
            await axios.post(`http://${HOST}:8000/data`, { status: { firstRun: true, firstRunTime: next4AM } }).catch((err) => {
                console.error("Error sending first run data to app:", err.message);
            });
        }
        return { currentTime, next4AM };
    }

    async function startScheduler(ENV, DEBUG) {
        let initialTimes;
        if (ENV === "production" || DEBUG === true) {
            initialTimes = await runTimes(ENV, DEBUG);
        }
        let schedulerRunning = false;
        let pointsCheckRunning = false;

        const launchSchedulerProcess = async () => {
            if (schedulerRunning) {
                console.log('Skipping duplicate scheduler start while a search process is still active.');
                return;
            }

            schedulerRunning = true;
            const child = spawn('node', [schedulerPath], { stdio: 'inherit' });

            child.on('error', (error) => {
                schedulerRunning = false;
                console.error(`Unable to start scheduler.js: ${error.message}`);
            });

            child.on('exit', async (code) => {
                console.log(`scheduler.js exited with code ${code}`);
                schedulerRunning = false;

                await axios.post(`http://${HOST}:8000/data`, { status: { firstRun: false, firstRunTime: null } }).catch((err) => {
                    console.error("Error sending first run data to app:", err.message);
                });
            });
        };

        const recordPoints = async () => {
            if (schedulerRunning || pointsCheckRunning) {
                console.log('Deferring points check until the search browser is idle.');
                setTimeout(recordPoints, 5 * 60 * 1000);
                return;
            }

            pointsCheckRunning = true;
            try {
                const points = await search(1, 1, false, true);
                if (!Number.isSafeInteger(points)) {
                    throw new Error(`Invalid points total returned by Rewards: ${points}`);
                }

                console.log(`\n💰 Current Points: ${points}`);
                await db.read();
                db.data.pointsHistory ||= [];
                db.data.pointsHistory.push({ timestamp: Date.now(), points });
                db.data.pointsHistory = db.data.pointsHistory.slice(-7);
                await db.write();
            } catch (error) {
                console.error(`Error recording Rewards points: ${error.message}`);
            } finally {
                pointsCheckRunning = false;
            }
        };

        setTimeout(() => {
            if (ENV === "production" || DEBUG === true) {
                console.log("Starting searches at: ", moment().tz("America/New_York").format("dddd, h:mm A"), "\n");
            }

            void launchSchedulerProcess();

            setInterval(async () => {
                if (fs.existsSync(logFilePath) && fs.statSync(logFilePath).size >= (1024 * 256)) {
                    fs.truncateSync(logFilePath, 0);
                    console.log("Log file truncated to prevent uncontrolled growth.");
                }

                await launchSchedulerProcess();
            }, ENV === "development" ? 1000 * 60 * 7 : 24 * 60 * 60 * 1000);

            if (ENV === "production") {
                setInterval(recordPoints, 1000 * 60 * 60 * 23 + (1000 * 60 * 30));
            }
        }, ENV === "development" ? 1000 * 60 : initialTimes.next4AM - initialTimes.currentTime);
    }

    startScheduler(ENV, DEBUG);

}