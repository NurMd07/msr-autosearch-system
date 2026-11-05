
const resetTime = document.querySelector('.schedule .reset-time-value');
const randomTime1 = document.querySelector('.schedule .random-time1-value');

const completionTime = document.querySelector('.schedule .completion-time-value');
const randomTime1Platform = document.querySelector('.schedule .random-time1-platform');


const pcRunning = document.querySelector('.pc-content-running');
const pcCompleted = document.querySelector('.pc-content-completed');
const pcSchedule = document.querySelector('.pc-content-schedule');
const msrId = document.querySelector('.header .msr-id');
const currentTimeValue = document.querySelector('.current-time-value');

const pointsHistoryContainer = document.querySelector('.points-history');
const pointsHistoryBtn = document.querySelector('.points-history-btn');
const pointsHistoryContainerCloseBtn = pointsHistoryContainer.querySelector('.close-btn');

pointsHistoryBtn.addEventListener('click', () => {
    pointsHistoryContainer.classList.toggle('hidden');
});

pointsHistoryContainerCloseBtn.addEventListener('click', () => {
    pointsHistoryContainer.classList.add('hidden');
});

document.addEventListener('click', (e) => {
    if (e.target === pointsHistoryContainer) {
        pointsHistoryContainer.classList.add('hidden');
    }
});

// 1. Activate the plugins
dayjs.extend(window.dayjs_plugin_utc);
dayjs.extend(window.dayjs_plugin_timezone);

// 2. Use it!
const nyTime = dayjs().tz("America/New_York").format('D MMM h:mm A');
const istTime = dayjs().tz("Asia/Kolkata").format('D MMM h:mm A');
currentTimeValue.innerText = nyTime;

setInterval(() => {
    const nyTime = dayjs().tz("America/New_York").format('D MMM h:mm A');
    currentTimeValue.innerText = nyTime;
}, 10000); 


function timeLeft(targetTime) {
    const now = dayjs();
    const target = dayjs(targetTime);
    const diffInHours = target.diff(now, 'hour');
    return diffInHours > 0 ? diffInHours : 0;
}

const toNumericPoints = (value) => {
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : 0;
    }

    if (typeof value === 'string') {
        const cleaned = value.replace(/[^\d.-]/g, '');
        const numericValue = Number(cleaned);
        return Number.isFinite(numericValue) ? numericValue : 0;
    }

    return 0;
};

const hasData = obj =>
    obj &&
    typeof obj === "object" &&
    Object.keys(obj).length > 0;

async function getData() {
    try {
        const data = await axios.get('/data')
        if (hasData(data.data.schedule)) {
            resetTime.innerHTML = `${dayjs(data.data.schedule.resetTime).tz("America/New_York").format('D MMM h:mm A')}  ⌚`;
            randomTime1.innerHTML = `<span class="text-[0.65rem] text-gray-400 me-3">(${timeLeft(data.data.schedule.randomTime1)} Hours Left)</span> ${dayjs(data.data.schedule.randomTime1).tz("America/New_York").format('D MMM h:mm A')} `;
         
            completionTime.innerText = `🚀 ${Math.round(data.data.schedule.completionTime / 1000 / 60)} minutes`;
        } else {
            resetTime.innerHTML = `${dayjs(data.data.status.firstRunTime).tz("America/New_York").format('D MMM h:mm A')}  ⌚`;
        }

        msrId.innerText = `${data.data.id}`;
        const schedule = data.data.schedule || {};

        if (hasData(data.data.progress1)) {
            randomTime1Platform.innerText = `(PC)`;
            pcRunning.innerText = data.data.progress1.randomTime1Running ? '✅' : '❌';
            pcCompleted.innerText = data.data.progress1.randomTime1Completed ? '✅' : '❌';

            if (schedule.randomTime1) {
                pcSchedule.innerText = `${dayjs(schedule.randomTime1).tz("America/New_York").format('D MMM h:mm A')}`;
            }
        } else {
            if (schedule.randomTime1) {
                pcSchedule.innerText = `${dayjs(schedule.randomTime1).tz("America/New_York").format('D MMM h:mm A')}`;
            }
            pcRunning.innerText = '➖';
            pcCompleted.innerText = '➖';
        }

        if (data.data.pointsHistory && data.data.pointsHistory.length > 0) {
            pointsHistoryContainer.querySelector('.points-history-content').innerHTML = '';
            data.data.pointsHistory.forEach((entry, index) => {
                const pointElement = document.createElement('div');
                pointElement.classList.add('points-history-item', 'flex', 'justify-between', 'w-full');
                const timestamp = dayjs(entry.timestamp).tz("America/New_York").format('D MMM');
                const currentPoints = toNumericPoints(entry.points);
                const previousPoints = index > 0 ? toNumericPoints(data.data.pointsHistory[index - 1].points) : 0;
                const pointsDiff = index === 0 ? 0 : currentPoints - previousPoints;

                pointElement.innerHTML = `
                     <span class="date w-1/2 ">${timestamp}</span>
                    <span class="points w-1/2 bg-gray-200 p-1 rounded">${currentPoints.toLocaleString()}
                        <span class="points-diff ${index === 0 ? 'text-gray-500' : pointsDiff > 0 ? 'text-green-600' : 'text-red-600'} ps-2">(${pointsDiff > 0 ? '+' : ''}${pointsDiff})</span>
                    </span>
                `;
                pointsHistoryContainer.querySelector('.points-history-content').appendChild(pointElement);
            });
        } else {
            const noDataElement = document.createElement('p');
            noDataElement.innerText = 'No points history available yet.';
            pointsHistoryContainer.querySelector('.points-history-content').appendChild(noDataElement);
        }

    } catch (err) {
        console.error(err);
    }
}
const logContainer = document.querySelector('.log-content');
const eventSource = new EventSource(`${window.location.origin}/stream-logs`);

eventSource.onmessage = (event) => {

    const data = JSON.parse(event.data);
    const lineElement = document.createElement('div');
    const splitIndex = data.message.indexOf(']');
    if (splitIndex === -1) return;
    const timestamp = data.message.slice(0, splitIndex + 1);
    let message = data.message.slice(splitIndex + 2).trim();
    if (message.split('=').length - 1 >= 8) {
        message = "======================="
    }
    if (message === '' || message.indexOf('doten') !== -1) return;
    lineElement.innerHTML = `<span class="font-bold text-[0.65rem] pe-2 text-gray-500">${timestamp}</span><span> ${message}</span>`;
    logContainer.appendChild(lineElement);

    // Auto-scroll to bottom
    logContainer.scrollTop = logContainer.scrollHeight;
};

eventSource.onerror = (err) => {
    console.error("SSE failed:", err);
    eventSource.close();
};

getData();
setInterval(getData, 60000); // Refresh data every minute