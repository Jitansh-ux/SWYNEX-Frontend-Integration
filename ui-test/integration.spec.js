import {test,expect} from '@playwright/test';
const headers={'X-TaskFlow-Request':'1'};
const creds={email:'jitansh-'+Date.now()+'@example.test',password:'test-password-123'};
test('TaskFlow real UI: register, login, task CRUD, filters, persistence, loading and retry',async({page})=>{
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Welcome back'})).toBeVisible();
 await page.getByRole('button',{name:'Create account'}).click();
 await page.getByLabel('Full name').fill('Jitansh Binwal');
 await page.getByLabel('Email address').fill(creds.email);
 await page.getByLabel('Password').fill(creds.password);
 await page.getByRole('button',{name:'Create account'}).click();
 await expect(page.getByRole('heading',{name:'My tasks'})).toBeVisible();
 await expect(page.getByText('Your workspace is ready')).toBeVisible();
 await page.getByRole('button',{name:'New task'}).first().click();
 await page.getByLabel('Task title').fill('   ');
 await page.getByRole('button',{name:'Create task'}).click();
 await expect(page.getByRole('alert')).toContainText('title must contain');
 await page.getByLabel('Task title').fill('Build frontend integration');
 await page.getByLabel('Description').fill('Connect dashboard to the REST API');
 await page.getByLabel('Priority',{exact:true}).selectOption('high');
 await page.getByLabel('Status',{exact:true}).selectOption('in-progress');
 await page.getByLabel('Due date').fill('2026-12-22');
 await page.getByRole('button',{name:'Create task'}).click();
 await expect(page.getByText('Build frontend integration',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Edit Build frontend integration'}).click();
 await page.getByLabel('Task title').fill('Integrate task dashboard');
 await page.getByRole('button',{name:'Save changes'}).click();
 await expect(page.getByText('Integrate task dashboard',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Complete Integrate task dashboard'}).click();
 await expect(page.getByRole('button',{name:'Reopen Integrate task dashboard'})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('button',{name:'Reopen Integrate task dashboard'})).toBeVisible();
 await page.getByLabel('Search tasks').fill('not present');
 await expect(page.getByText('No matching tasks')).toBeVisible();
 await page.getByRole('button',{name:'Clear filters'}).click();
 await page.getByLabel('Filter priority').selectOption('low');
 await expect(page.getByText('No matching tasks')).toBeVisible();
 await page.getByRole('button',{name:'Clear filters'}).click();
 // Simulate a delayed API and a network failure, then remove the interception and retry the real API.
 await page.route('**/api/tasks',async route=>{await new Promise(r=>setTimeout(r,900));await route.abort('failed');});
 await page.getByRole('button',{name:'Refresh'}).click();
 await expect(page.getByText('Loading your tasks…')).toBeVisible();
 await expect(page.getByRole('alert')).toContainText('Could not connect');
 await page.unroute('**/api/tasks');
 await page.getByRole('button',{name:'Retry'}).click();
 await expect(page.getByText('Integrate task dashboard',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Delete Integrate task dashboard'}).click();
 await page.getByRole('button',{name:'Delete task',exact:true}).click();
 await expect(page.getByText('Your workspace is ready')).toBeVisible();
 await page.getByRole('button',{name:'Sign out'}).click();
 await expect(page.getByRole('heading',{name:'Welcome back'})).toBeVisible();
 await page.getByLabel('Email address').fill(creds.email);
 await page.getByLabel('Password').fill('incorrect-password');
 await page.getByRole('button',{name:'Sign in'}).click();
 await expect(page.getByRole('alert')).toContainText('Invalid email or password');
 await page.getByLabel('Password').fill(creds.password);
 await page.getByRole('button',{name:'Sign in'}).click();
 await expect(page.getByRole('heading',{name:'My tasks'})).toBeVisible();
});
test('Seed actual API data and capture desktop/mobile UI',async({page,request})=>{
 const user={name:'Jitansh Binwal',email:'showcase@example.test',password:'demo-password-123'};
 expect((await page.request.post('/api/auth/register',{headers,data:user})).status()).toBe(201);
 expect((await page.request.post('/api/auth/login',{headers,data:{email:user.email,password:user.password}})).status()).toBe(200);
 const sample=[
 {title:'Finalize project architecture',description:'Document system flow and database model',status:'completed',priority:'medium',dueDate:'2026-12-17'},
 {title:'Implement authentication',description:'JWT sessions and protected task routes',status:'completed',priority:'high',dueDate:'2026-12-18'},
 {title:'Connect React dashboard',description:'Integrate REST API and loading states',status:'in-progress',priority:'high',dueDate:'2026-12-21'},
 {title:'Validate task forms',description:'Handle invalid input and API error responses',status:'in-progress',priority:'medium',dueDate:'2026-12-22'},
 {title:'Prepare deployment',description:'Configure environment and production build',status:'pending',priority:'high',dueDate:'2026-12-24'},
 {title:'Write final project documentation',description:'Add setup instructions and test evidence',status:'pending',priority:'low',dueDate:'2026-12-26'}
 ];
 for(const task of sample)expect((await page.request.post('/api/tasks',{headers,data:task})).status()).toBe(201);
 await page.goto('/');
 await expect(page.getByText('Connect React dashboard',{exact:true})).toBeVisible();
 await page.screenshot({path:'docs/dashboard.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await expect(page.getByRole('heading',{name:'My tasks'})).toBeVisible();
 await page.screenshot({path:'docs/mobile.png',fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'Open navigation'}).click();
 await expect(page.getByRole('button',{name:'All tasks'})).toBeVisible();
});
