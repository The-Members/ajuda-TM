# Copia o conteúdo publicado (sem os rascunhos) para o agent-tm local, no WSL, e sincroniza a central de ajuda.
# Uso, do Windows: wsl -d Ubuntu -- bash -l /mnt/c/Users/gabri/code/the-members/ajuda-TM/scripts/sincronizar-local.sh
C=/mnt/c/Users/gabri/code/the-members/ajuda-TM; D=~/code/the-members/agent-tm/storage/app/ajuda-conteudo
mkdir -p "$D"; rm -rf "$D/guias" "$D/telas" "$D/img"
cp -r "$C/guias" "$C/telas" "$C/img" "$D/"; rm -rf "$D/guias/rascunho"
cp "$C/telas.yml" "$D/"; [ -f "$C/guias.yml" ] && cp "$C/guias.yml" "$D/" || rm -f "$D/guias.yml"
cd ~/code/the-members/agent-tm
./vendor/bin/sail artisan migrate --force 2>&1 | tail -3
./vendor/bin/sail artisan ajuda:sincronizar storage/app/ajuda-conteudo 2>&1 | grep -v "API key\|\"error\"\|\"message\"\|^ *[{}]\|^$\|status code 401" | tail -15
./vendor/bin/sail artisan view:clear 2>&1 | tail -1
./vendor/bin/sail artisan octane:reload 2>&1 | tail -1
