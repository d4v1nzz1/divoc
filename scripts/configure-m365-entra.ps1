[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$applicationName = 'DIVOC Reservation Mailer'

Import-Module Microsoft.Graph.Authentication
Import-Module Microsoft.Graph.Applications

Connect-MgGraph `
    -Scopes 'Application.ReadWrite.All' `
    -UseDeviceAuthentication `
    -NoWelcome

try {
    $context = Get-MgContext
    if (-not $context.TenantId) {
        throw 'Microsoft Graph no devolvió un tenant autenticado.'
    }

    $escapedName = $applicationName.Replace("'", "''")
    $applications = @(Get-MgApplication -Filter "displayName eq '$escapedName'" -All)

    if ($applications.Count -gt 1) {
        throw "Existen varias aplicaciones llamadas '$applicationName'; no se modificó ninguna."
    }

    if ($applications.Count -eq 0) {
        $application = New-MgApplication `
            -DisplayName $applicationName `
            -SignInAudience 'AzureADMyOrg'
        $applicationAction = 'created'
    }
    else {
        $application = $applications[0]
        $applicationAction = 'existing'
    }

    $servicePrincipals = @(Get-MgServicePrincipal -Filter "appId eq '$($application.AppId)'" -All)
    if ($servicePrincipals.Count -gt 1) {
        throw "Existen varias instancias empresariales para AppId '$($application.AppId)'."
    }

    if ($servicePrincipals.Count -eq 0) {
        $servicePrincipal = New-MgServicePrincipal -AppId $application.AppId
        $servicePrincipalAction = 'created'
    }
    else {
        $servicePrincipal = $servicePrincipals[0]
        $servicePrincipalAction = 'existing'
    }

    [pscustomobject]@{
        Status                   = 'DIVOC_ENTRA_READY'
        TenantId                 = $context.TenantId
        Account                  = $context.Account
        ApplicationAction        = $applicationAction
        ApplicationClientId      = $application.AppId
        ApplicationObjectId      = $application.Id
        ServicePrincipalAction   = $servicePrincipalAction
        ServicePrincipalObjectId = $servicePrincipal.Id
        GlobalApiPermissions     = @($application.RequiredResourceAccess).Count
    } | ConvertTo-Json -Compress
}
finally {
    Disconnect-MgGraph | Out-Null
}
