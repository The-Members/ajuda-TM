C=/mnt/c/Users/gabri/code/the-members/ajuda-TM; D=~/code/the-members/agent-tm/storage/app/ajuda-conteudo
mkdir -p "$D"; rm -rf "$D/guias" "$D/telas" "$D/img"
cp -r "$C/guias" "$C/telas" "$C/img" "$D/"; cp "$C/telas.yml" "$D/"; [ -f "$C/guias.yml" ] && cp "$C/guias.yml" "$D/" || rm -f "$D/guias.yml"
cd ~/code/the-members/agent-tm
git check-ignore storage/app/ajuda-conteudo/telas.yml || echo "NAO IGNORADO"
./vendor/bin/sail artisan migrate --force 2>&1 | tail -6
./vendor/bin/sail artisan ajuda:sincronizar storage/app/ajuda-conteudo 2>&1 | tail -25
./vendor/bin/sail artisan view:clear 2>&1 | tail -1
./vendor/bin/sail artisan octane:reload 2>&1 | tail -1
for c in 'lg\:grid-cols-4' 'lg\:grid-cols-2' 'text-red-700' 'text-emerald-700' 'w-14' 'w-24' 'w-16'; do grep -l -- "$c" public/ai/build/assets/*.css >/dev/null && echo "css ok $c" || echo "css FALTA $c"; done
ls public/hot 2>/dev/null
