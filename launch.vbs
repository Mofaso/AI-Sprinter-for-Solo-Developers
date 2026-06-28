Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "d:\AI Sprint Planner for Solo Builders"
' Run the NPM start command silently (0 means hide window)
WshShell.Run "cmd /c npm start", 0, False
