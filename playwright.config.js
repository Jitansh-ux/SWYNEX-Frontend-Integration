import {defineConfig} from '@playwright/test';
export default defineConfig({
 testDir:'./ui-test',workers:1,timeout:30000,
 use:{baseURL:'http://127.0.0.1:4173',viewport:{width:1440,height:1100},launchOptions:{...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']}},
 webServer:{command:'node scripts/test-server.js',url:'http://127.0.0.1:4173/api/health',reuseExistingServer:false,timeout:10000}
});
