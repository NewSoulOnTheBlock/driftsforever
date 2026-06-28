# register-task.ps1 - register DriftSupervisor as a logon Scheduled Task (current user, no admin)
$ErrorActionPreference = "Stop"
$taskName = "DriftSupervisor"
$script   = "C:\Users\roota\driftsforever\local\drift-supervisor.ps1"

# Remove any prior version so this is idempotent
Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue

$action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`""

# At logon of THIS user, with a 1-minute delay so network/desktop settle
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERNAME"
$trigger.Delay = "PT1M"

# Run only when logged on, normal rights, allow on battery, no time limit
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -ExecutionTimeLimit ([TimeSpan]::Zero)

$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal | Out-Null

Write-Host "registered: $taskName"
$t = Get-ScheduledTask -TaskName $taskName
Write-Host ("  state:   {0}" -f $t.State)
Write-Host ("  trigger: AtLogOn user={0} delay={1}" -f $t.Triggers[0].UserId, $t.Triggers[0].Delay)
Write-Host ("  action:  {0} {1}" -f $t.Actions[0].Execute, $t.Actions[0].Arguments)
