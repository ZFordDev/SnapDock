// scripts.js — SnapDock Orchestrator

import { initApp } from "./modules/ui/app.js";
import { initEditorSync } from "./modules/ui/editorSync.js";
import { initFileTree } from "./modules/file/tree.js";
import { initResizer } from "./modules/ui/resizer.js";
import { openFileDialog, handleFileOpen } from "./modules/file/open.js";
import { respondToDirtyStateRequest } from "./modules/system/dirtyState.js";
import { save_all_tabs } from "./modules/file/tabs.js";
import { initDropdownToggles, initToolsDropdown } from "./modules/ui/dropdownMenus.js";
import { initMetrics } from "./modules/ui/metrics.js";
import { initEditorFont } from "./modules/ui/editorFont.mjs";
import { clearWorkspace } from "./modules/file/workspace.js";
import { initSessionRestore, clearSession, waitForSessionRestore } from "./modules/file/session.js";
import { initEditorIndent } from "./modules/ui/editorIndent.js";
import { initActiveLine } from "./modules/ui/activeLine.js";

// Helper
function byId(id) {
  return document.getElementById(id);
}

// Dirty State Request Listener
window.workspaceAPI.onDirtyStateRequest(respondToDirtyStateRequest);

// close-flow save all request frm main process
window.workspaceAPI.onSaveAllForCloseRequest(async() => {
  try{
    const result = await save_all_tabs();
    window.workspaceAPI.sendSaveAllForCloseResult({
      ok:result.failedCount === 0,
      ...result
    })
  }catch(err){
    window.workspaceAPI.sendSaveAllForCloseResult({
      ok:false,
      savedCount:0,
      failedCount:1,
      failedTabs:[],
      error: err.message || String(err)
    });
  }
})

window.workspaceAPI.onClearForCloseRequest(() => {
  clearWorkspace();
  clearSession();
  window.workspaceAPI.sendClearForCloseResult();
});

// --- MAIN BOOTSTRAP ---
window.addEventListener("DOMContentLoaded", () => {

  // Register the session restore listener BEFORE initApp() so it can catch
  // the startup snapdock:workspaceLoaded event dispatched during initApp.
  initSessionRestore();

  // Core App Initialization
  initApp();

  // ZFordDev: restore saved font settings before filling the Tools font controls.
  initEditorFont();

  // Dropdown menus (Open, Save, Tools)
  initDropdownToggles();
  initToolsDropdown();

  // UI Modules
  initEditorSync();
  initResizer();
  initEditorIndent();
  initActiveLine();

  // File Tree
  const fileTreeList = byId("fileTreeList");
  if (fileTreeList) initFileTree(fileTreeList);

  // File Open Button (inside the Open dropdown — same ID)
  byId("openFileBtnTop")?.addEventListener("click", openFileDialog);

  // metrics for footer
  const editor = document.getElementById("markdownInputMain");
  initMetrics(editor);

  // ZFordDev: serialize OS opens so existing tab handling and file checks are reused.
  let pendingOpen = waitForSessionRestore().catch(console.error);
  window.electronAPI.onOpenFile((filePath) => {
    pendingOpen = pendingOpen.then(() =>
      handleFileOpen(filePath, filePath.split(/[\\/]/).pop())
    ).catch(console.error);
  });
  pendingOpen.then(() => window.electronAPI.filesReady());

});
