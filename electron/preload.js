const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('classroom', {
  students: {
    list: invoke('students:list'),
    add: invoke('students:add'),
    addMany: invoke('students:addMany'),
    importMany: invoke('students:importMany'),
    update: invoke('students:update'),
    clearAll: invoke('students:clearAll'),
    remove: invoke('students:remove')
  },
  attendance: {
    get: invoke('attendance:get'),
    save: invoke('attendance:save'),
    dates: invoke('attendance:dates'),
    report: invoke('attendance:report')
  },
  grades: {
    activities: invoke('grades:activities'),
    createActivity: invoke('grades:createActivity'),
    renameActivity: invoke('grades:renameActivity'),
    deleteActivity: invoke('grades:deleteActivity'),
    list: invoke('grades:list'),
    set: invoke('grades:set')
  },
  groups: {
    list: invoke('groups:list'),
    save: invoke('groups:save'),
    remove: invoke('groups:remove')
  },
  tools: {
    options: invoke('tools:options'),
    addOption: invoke('tools:addOption'),
    removeOption: invoke('tools:removeOption')
  },
  settings: {
    get: invoke('settings:get'),
    set: invoke('settings:set')
  },
  participation: {
    list: invoke('participation:list'),
    set: invoke('participation:set')
  },
  dashboard: {
    get: invoke('dashboard:get')
  },
  exports: {
    attendance: invoke('export:attendance'),
    grades: invoke('export:grades'),
    groups: invoke('export:groups')
  },
  backup: {
    export: invoke('backup:export'),
    restore: invoke('backup:restore')
  }
});
