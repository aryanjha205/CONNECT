/**
 * CONNECT OS — Interactive Terminal Connected to Cloud Virtual Filesystem
 */
import { osState, emit } from "../state.js";
import { apiRequest } from "../api.js";
import { launchApp } from "./registry.js";
import { updatePreference } from "../desktop.js";

export function mountTerminal(container) {
  let cwdId = "root";
  let cwdPath = "~";
  let cmdHistory = [];
  let histIdx = -1;

  container.innerHTML = `
    <div class="terminal-shell" id="term-shell">
      <div class="terminal-output" id="term-output"></div>
      <div class="terminal-input-line">
        <span class="terminal-prompt" id="term-prompt">${osState.user?.username || "user"}@connect:${cwdPath}$</span>
        <input type="text" class="terminal-cmd-input" id="term-input" autocomplete="off" spellcheck="false" />
      </div>
    </div>
  `;

  const output = container.querySelector("#term-output");
  const promptEl = container.querySelector("#term-prompt");
  const input = container.querySelector("#term-input");

  function print(line = "") {
    output.textContent += line + "\n";
    output.scrollTop = output.scrollHeight;
  }

  function updatePrompt() {
    promptEl.textContent = `${osState.user?.username || "user"}@Mac:${cwdPath}$`;
  }

  function childrenOf(folderId) {
    return osState.filesCache.filter((f) => !f.is_trashed && f.parent_id === folderId);
  }

  print("macOS Terminal — Cloud Virtual Filesystem Ready");
  print("Type 'help' for available commands.\n");

  const COMMANDS = {
    help: () => {
      print(
        [
          "Available Commands:",
          "  ls / ll        List directory contents",
          "  cd <dir>       Change directory (cd .., cd ~, cd Documents)",
          "  pwd            Print current directory",
          "  mkdir <name>   Create a new folder in MongoDB Atlas",
          "  touch <name>   Create an empty file",
          "  cat <file>     Display file contents",
          "  rm <name>      Move file/folder to Trash",
          "  find <query>   Search files by name",
          "  neofetch       Display CONNECT OS system information",
          "  open <app>     Launch any CONNECT OS application",
          "  theme <mode>   Switch OS theme (dark | light)",
          "  calc <expr>    Evaluate math expression",
          "  whoami / date / uptime / history / clear",
        ].join("\n")
      );
    },
    clear: () => {
      output.textContent = "";
    },
    pwd: () => print(cwdPath === "~" ? "/home/" + (osState.user?.username || "user") : cwdPath),
    whoami: () => print(osState.user?.username || "explorer"),
    date: () => print(new Date().toString()),
    uptime: () => {
      const secs = Math.floor((Date.now() - osState.bootTime) / 1000);
      print(`up ${Math.floor(secs / 60)}m ${secs % 60}s`);
    },
    history: () => cmdHistory.forEach((c, i) => print(`  ${i + 1}  ${c}`)),
    neofetch: () => {
      print(
        [
          "                    'c.          ",
          "                 ,xNMM.          ",
          "               .OMMMMo           ",
          "               OMMM0,            ",
          "     .;loddo:' loolloddol;.      ",
          "   cKMMMMMMMMMMNWMMMMMMMMMM0:    ",
          " .KMMMMMMMMMMMMMMMMMMMMMMMWd.    ",
          " XMMMMMMMMMMMMMMMMMMMMMMMX.      ",
          ";MMMMMMMMMMMMMMMMMMMMMMMM:       ",
          ":MMMMMMMMMMMMMMMMMMMMMMMM:       ",
          ".MMMMMMMMMMMMMMMMMMMMMMMMX.      ",
          " kMMMMMMMMMMMMMMMMMMMMMMMMWd.    ",
          " .XMMMMMMMMMMMMMMMMMMMMMMMMMMk   ",
          "  .XMMMMMMMMMMMMMMMMMMMMMMMMK.   ",
          "    kMMMMMMMMMMMMMMMMMMMMMMd     ",
          "     ;KMMMMMMMWXXWMMMMMMMk.      ",
          "       .cooc,.    .,coo:.        ",
          `  OS:       macOS 15.2 (WebCore)`,
          `  User:     ${osState.user?.display_name || "Explorer"}`,
          `  Backend:  Python Flask + MongoDB Atlas`,
          `  Theme:    ${osState.preferences.theme} (${osState.preferences.accent_color})`,
          `  Windows:  ${osState.windows.length} running`,
          `  Files:    ${osState.filesCache.length} cloud items`,
        ].join("\n")
      );
    },
    ls: () => {
      const items = childrenOf(cwdId);
      if (items.length === 0) return print("(empty)");
      print(items.map((i) => (i.type === "folder" ? `[DIR]  ${i.name}/` : `       ${i.name} (${i.size} B)`)).join("\n"));
    },
    ll: () => COMMANDS.ls(),
    cd: (args) => {
      const target = args[0] || "~";
      if (target === "~" || target === "/") {
        cwdId = "root";
        cwdPath = "~";
      } else if (target === "..") {
        if (cwdId !== "root") {
          const cur = osState.filesCache.find((f) => f.id === cwdId);
          cwdId = cur?.parent_id || "root";
          cwdPath = cwdId === "root" ? "~" : "~/" + (osState.filesCache.find((f) => f.id === cwdId)?.name || "");
        }
      } else {
        const match = childrenOf(cwdId).find((f) => f.type === "folder" && f.name.toLowerCase() === target.toLowerCase());
        if (!match) return print(`cd: no such directory: ${target}`);
        cwdId = match.id;
        cwdPath = cwdPath === "~" ? `~/${match.name}` : `${cwdPath}/${match.name}`;
      }
      updatePrompt();
    },
    mkdir: async (args) => {
      const name = args.join(" ");
      if (!name) return print("usage: mkdir <folder_name>");
      try {
        const res = await apiRequest("/api/files/folder", {
          method: "POST",
          body: JSON.stringify({ name, parent_id: cwdId }),
        });
        osState.filesCache.push(res.file);
        emit("files:changed");
        print(`Created directory '${res.file.name}'`);
      } catch (e) {
        print(`mkdir: ${e.message}`);
      }
    },
    touch: async (args) => {
      const name = args.join(" ");
      if (!name) return print("usage: touch <filename>");
      try {
        const res = await apiRequest("/api/files/file", {
          method: "POST",
          body: JSON.stringify({ name, parent_id: cwdId, content: "" }),
        });
        osState.filesCache.push(res.file);
        emit("files:changed");
        print(`Created file '${res.file.name}'`);
      } catch (e) {
        print(`touch: ${e.message}`);
      }
    },
    cat: async (args) => {
      const name = args.join(" ");
      const item = childrenOf(cwdId).find((f) => f.type === "file" && f.name.toLowerCase() === name.toLowerCase());
      if (!item) return print(`cat: ${name}: No such file`);
      const res = await apiRequest(`/api/files/${item.id}`);
      print(res.file?.is_base64 ? "[Binary file]" : res.file?.content || "");
    },
    rm: async (args) => {
      const name = args.join(" ");
      const item = childrenOf(cwdId).find((f) => f.name.toLowerCase() === name.toLowerCase());
      if (!item) return print(`rm: ${name}: No such file or directory`);
      await apiRequest(`/api/files/${item.id}`, { method: "DELETE" });
      item.is_trashed = true;
      emit("files:changed");
      print(`Moved '${item.name}' to Trash`);
    },
    find: (args) => {
      const q = args.join(" ").toLowerCase();
      const matches = osState.filesCache.filter((f) => !f.is_trashed && f.name.toLowerCase().includes(q));
      print(matches.map((m) => `${m.type === "folder" ? "D" : "F"} ${m.name}`).join("\n") || "No matches.");
    },
    theme: (args) => {
      const mode = args[0];
      if (mode === "dark" || mode === "light") {
        updatePreference({ theme: mode });
        print(`Theme switched to ${mode}`);
      } else {
        print("usage: theme dark|light");
      }
    },
    calc: (args) => {
      const expr = args.join(" ");
      try {
        const val = Function(`"use strict"; return (${expr})`)();
        print(String(val));
      } catch {
        print("Invalid math expression.");
      }
    },
    open: (args) => {
      const id = args.join("-").toLowerCase();
      const map = { files: "file-manager", finder: "file-manager", browser: "web-browser", ai: "ai-assistant", calc: "calculator", store: "app-store" };
      const target = map[id] || id;
      const opened = launchApp(target);
      print(opened ? `Launched ${target}` : `Unknown app '${target}'. Try: file-manager, web-browser, ai-assistant, notes, calculator, calendar, settings`);
    },
  };

  async function runLine(raw) {
    const line = raw.trim();
    print(`${promptEl.textContent} ${line}`);
    if (!line) return;
    cmdHistory.unshift(line);
    histIdx = -1;
    const parts = line.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1);
    if (COMMANDS[cmd]) {
      await COMMANDS[cmd](args);
    } else {
      print(`${cmd}: command not found. Type 'help'.`);
    }
  }

  container.querySelector("#term-shell").onclick = () => input.focus();
  input.addEventListener("keydown", async (e) => {
    if (e.key === "Enter") {
      const val = input.value;
      input.value = "";
      await runLine(val);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (histIdx < cmdHistory.length - 1) {
        histIdx++;
        input.value = cmdHistory[histIdx];
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (histIdx > 0) {
        histIdx--;
        input.value = cmdHistory[histIdx];
      } else {
        histIdx = -1;
        input.value = "";
      }
    }
  });
  setTimeout(() => input.focus(), 30);
}
