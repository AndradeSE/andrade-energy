$ErrorActionPreference = 'Stop'

$netlify = Invoke-RestMethod 'https://andrade-energy-api-reserva.netlify.app/health' -TimeoutSec 15
$render = Invoke-RestMethod 'https://andrade-energy-api-reserva-producao.onrender.com/health' -TimeoutSec 15

if ($netlify.environment -ne 'production' -or $render.environment -ne 'production') {
    throw 'Os endpoints consultados precisam ser os de produção.'
}

if ($netlify.executor -ne 'RENDER') {
    throw "Publicação direta bloqueada: $($netlify.executor) atende a produção. Valide a nova revisão em um deploy separado e prepare a troca pelo controle de contingência antes de substituir a versão ativa."
}

if ($netlify.contingency.readyForFailover -ne $true -or $render.contingency.readyForFailover -ne $true) {
    throw 'Uma das reservas está sem revisão validada. Confira a contingência antes de publicar.'
}

Write-Output 'As duas reservas estão validadas e o Render Principal é o executor ativo.'
