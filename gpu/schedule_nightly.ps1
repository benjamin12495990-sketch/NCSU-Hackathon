# Registers a Windows scheduled task that runs the nightly training (gpu\run_overnight.ps1 -Nightly) every day.
#
#   .\gpu\schedule_nightly.ps1                 # every day at 01:17
#   .\gpu\schedule_nightly.ps1 -Time 23:43     # another time
#   .\gpu\schedule_nightly.ps1 -Remove         # remove the task
#   .\gpu\schedule_nightly.ps1 -PushResults    # every night also pushes its results commit to GitHub
#
# The task: runs only while you are signed in, only on mains power (it will not start on battery and stops if the charger is pulled),
# may wake the laptop from sleep (Settings > System > Power: allow wake timers; a closed lid can still stop it), never runs two copies,
# and is stopped after 10 hours. The pipeline itself refuses to start while another pipeline (say, a long cycle) is still running.
# Logs: gpu\runs\pipeline\<date>_nightly\pipeline.log and REPORT.md; the console output goes to gpu\runs\pipeline\nightly_console.log.
[CmdletBinding()]
param([string]$Time = '01:17', [switch]$Remove, [switch]$PushResults)
$ErrorActionPreference = 'Stop'
$name = 'NCSU-Hackathon nightly training'
if ($Remove) {
    Unregister-ScheduledTask -TaskName $name -Confirm:$false
    Write-Host "Removed the scheduled task '$name'."
    exit 0
}
$repo = Split-Path -Parent $PSScriptRoot
$log = Join-Path $repo 'gpu\runs\pipeline\nightly_console.log'
New-Item -ItemType Directory -Force -Path (Split-Path $log) | Out-Null
# -WindowStyle Hidden: no console window appears, so there is none to close. Closing the window of a running task ends the run
# with Task Scheduler result 3221225786 (0xC000013A, "terminated as if by Ctrl+C"), the result the 2026-11-27 and 2026-11-28 runs ended with.
# A closed window is not the only cause: the hidden 2026-12-02 run ended the same way at 01:49 with no restart or sleep (LES-023).
# The laptop also does not reliably wake from Modern Standby for this task: on training nights keep it awake on mains power
# (powercfg /change standby-timeout-ac 0).
# Each night commits its own results (gpu/pipeline/publish.py, DEC-027); -PushResults also pushes them to GitHub.
$push = ''; if ($PushResults) { $push = ' --push-results' }
$cmd = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"& '$repo\gpu\run_overnight.ps1' -Nightly$push *>> '$log'`""
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $cmd -WorkingDirectory $repo
$trigger = New-ScheduledTaskTrigger -Daily -At $Time
# -Priority 4: normal priority. Task Scheduler's default (7) runs a task below normal, with low disk and memory priority too; on
# 2026-12-01 a late afternoon start, with the laptop in use, took 86 min for a job that took 28 min in a normal window (LES-022).
$settings = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 10) -Priority 4
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Force `
    -Description 'Retrains the NCSU-Hackathon models whose data or recipe changed (gpu\run_overnight.ps1 -Nightly).' | Out-Null
Write-Host "Scheduled '$name' every day at $Time. Check it in Task Scheduler; remove it with: .\gpu\schedule_nightly.ps1 -Remove"
$p = (Get-ScheduledTask -TaskName $name).Settings.Priority
Write-Host "Priority $p (4 = normal). Results: committed every night$(if ($PushResults) { ' and pushed' } else { ', not pushed (add -PushResults to push them too)' })."
