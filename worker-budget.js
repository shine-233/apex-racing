// Leave capacity for the renderer and browser. A single worker also covers
// browsers that hide their logical CPU count.
const capacity=Math.max(1,(globalThis.navigator?.hardwareConcurrency||1)-2)
const waiting=[]
let active=0
let dispatchPending=false

function dispatch(){
  dispatchPending=false
  while(waiting.length&&active<capacity){
    waiting.sort((left,right)=>right.priority-left.priority)
    const task=waiting.shift()
    task.slots=1
    active++
    const start=task.start
    task.start=null
    start(capacity)
  }
}

function requestDispatch(){
  if(dispatchPending||!waiting.length)return
  dispatchPending=true
  queueMicrotask(dispatch)
}

// Defer dispatch so a scene switch can cancel a group of jobs together.
export function scheduleWorkers(start,priority){
  const task={start,priority,slots:0}
  waiting.push(task)
  requestDispatch()
  return {
    prioritize(){task.priority=2},
    // Secondary workers must never wait for a slot held by their own job.
    addHelper(){
      if(!task.slots||active>=capacity)return false
      // Keep a primary slot for every equally urgent job in this batch.
      let free=capacity-active
      for(const other of waiting)if(other.priority>=task.priority&&--free===0)return false
      task.slots++
      active++
      return true
    },
    releaseHelper(){
      if(task.slots<=1)return
      task.slots--
      active--
      requestDispatch()
    },
    release(){
      if(task.start){
        waiting.splice(waiting.indexOf(task),1)
        task.start=null
      }else if(task.slots){
        active-=task.slots
        task.slots=0
        requestDispatch()
      }
    }
  }
}
