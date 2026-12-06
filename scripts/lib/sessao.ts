import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { RAIZ } from './comum.ts';

export const LARGURA = 1440;
export const ALTURA = 900;
export const ESTADO = path.join(RAIZ, '.auth', 'estado.json');

export function baseUrl(): string {
  return (process.env.AJUDA_BASE_URL || 'http://localhost:3003').replace(/\/$/, '');
}

export async function abrirNavegador(): Promise<Browser> {
  // Usa o Chrome instalado (não baixa outro navegador). AJUDA_NAVEGADOR=chromium usa o do Playwright.
  const canal = process.env.AJUDA_NAVEGADOR || 'chrome';
  return chromium.launch({
    channel: canal === 'chromium' ? undefined : canal,
    headless: process.env.AJUDA_VER_NAVEGADOR !== '1',
    args: ['--hide-scrollbars', '--force-color-profile=srgb'],
  });
}

/** Esconde o que só existe em desenvolvimento e corta medição de uso: nada disso entra no vídeo. */
export async function limparAmbiente(contexto: BrowserContext): Promise<void> {
  await contexto.route(/google-analytics\.com|googletagmanager\.com|clarity\.ms|intercom|hotjar|facebook\.(net|com)\/tr/, rota => rota.abort());
  await contexto.addInitScript(() => {
    const estilo = document.createElement('style');
    estilo.textContent = `
      .tsqd-parent-container, .tsqd-open-btn-container, [aria-label="Open Tanstack query devtools"], nextjs-portal, #intercom-container, .intercom-lightweight-app { display: none !important; }
    `;
    const aplicar = () => document.documentElement && document.documentElement.appendChild(estilo);
    if (document.documentElement) aplicar();
    else document.addEventListener('DOMContentLoaded', aplicar);
  });
}

async function codigoDoMailpit(email: string, desde: string): Promise<string> {
  const mailpit = (process.env.AJUDA_MAILPIT_URL || 'http://localhost:8026').replace(/\/$/, '');
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const lista = (await (await fetch(`${mailpit}/api/v1/messages?limit=10`)).json()) as {
      messages: { Subject: string; Created: string; To: { Address: string }[] }[];
    };
    const mensagem = lista.messages.find(
      m => m.Created > desde && m.To.some(t => t.Address === email) && /^\d{6}\b/.test(m.Subject),
    );
    if (mensagem) return mensagem.Subject.slice(0, 6);
  }
  throw new Error(`O código de acesso de ${email} não chegou no Mailpit (${mailpit}) em 2 minutos.`);
}

async function estaLogado(pagina: Page): Promise<boolean> {
  await pagina.goto(`${baseUrl()}/inicio`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await pagina.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
  return !(await pagina.locator('#login-email').isVisible().catch(() => false)) && new URL(pagina.url()).pathname !== '/';
}

/**
 * Garante uma sessão válida do painel local e guarda em .auth/estado.json.
 * Login por código de 6 dígitos lido do Mailpit (só funciona em ambiente local).
 */
export async function garantirLogin(navegador: Browser): Promise<void> {
  const host = new URL(baseUrl()).hostname;
  if (!['localhost', '127.0.0.1'].includes(host) && !host.endsWith('.localhost') && !host.endsWith('.test')) {
    throw new Error(`A gravação só entra sozinha em ambiente local. AJUDA_BASE_URL aponta para ${host}.`);
  }
  if (existsSync(ESTADO)) {
    const contexto = await navegador.newContext({ storageState: ESTADO });
    const ok = await estaLogado(await contexto.newPage());
    await contexto.close();
    if (ok) return;
  }
  const email = process.env.AJUDA_LOGIN_EMAIL || 'admin@apple.com.br';
  const contexto = await navegador.newContext({ viewport: { width: LARGURA, height: ALTURA } });
  await limparAmbiente(contexto);
  const pagina = await contexto.newPage();
  await pagina.goto(`${baseUrl()}/`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await pagina.locator('#login-email').fill(email);
  const desde = new Date().toISOString();
  await pagina.getByRole('button', { name: 'Entrar', exact: true }).click();
  const codigo = await codigoDoMailpit(email, desde);
  await pagina.locator('#login-code').click();
  await pagina.keyboard.type(codigo, { delay: 60 });
  await pagina.waitForURL(url => url.pathname !== '/', { timeout: 120_000 });
  await pagina.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
  mkdirSync(path.dirname(ESTADO), { recursive: true });
  await contexto.storageState({ path: ESTADO });
  await contexto.close();
}

/** Tema do painel na gravação: AJUDA_TEMA=light ou dark. Vazio usa o padrão do produto. */
export async function aplicarTema(contexto: BrowserContext): Promise<void> {
  const tema = (process.env.AJUDA_TEMA || '').toLowerCase();
  if (tema !== 'light' && tema !== 'dark') return;
  await contexto.addCookies([{ name: 'tm_theme', value: tema, url: baseUrl() }]);
}

export async function tenantDaSessao(contexto: BrowserContext): Promise<string> {
  if (process.env.AJUDA_TENANT_ID) return process.env.AJUDA_TENANT_ID;
  const cookie = (await contexto.cookies(baseUrl())).find(c => c.name === 'tenant');
  if (!cookie) throw new Error('Não achei o cookie `tenant`. Defina AJUDA_TENANT_ID no .env.');
  return cookie.value;
}
