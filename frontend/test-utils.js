async function showTestTask(title='🎯 Test Task - Notification Demo') {
  const task = {id:Date.now(),title,description:'',category:'other',priority:'high',completed:false,due_at:Date.now()+60000};
  if (await dashboard.commit([task,...dashboard.tasks])) dashboard.showNotification('Test task added','success');
}
async function triggerTestNotification() {
  if ('Notification' in window && await Notification.requestPermission()==='granted') {
    new Notification('Task Scheduler',{body:'Test notification'});
  } else dashboard.showNotification('Enable browser notifications to receive reminders','warning');
}
function testTaskCreation() {return showTestTask('Test Task from Dashboard');}
async function testWorkflow() {await testTaskCreation(); await dashboard.loadTasks(); await triggerTestNotification();}
