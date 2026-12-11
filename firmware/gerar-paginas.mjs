// Gera firmware/balloone/paginas.h com os arquivos de interface/dist, compactados com gzip.
// Assim o robo entrega as paginas sozinho, com uma gravacao so.
// Uso, na raiz do repositorio: npm run firmware (faz o build e roda este script).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, relative, extname } from 'node:path';

const raiz = new URL('..', import.meta.url).pathname;
const dist = join(raiz, 'interface/dist');
const saida = join(raiz, 'firmware/balloone/paginas.h');

const tipos = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png',
};

function listar(pasta) {
  return readdirSync(pasta, { withFileTypes: true }).flatMap(item => {
    const caminho = join(pasta, item.name);
    return item.isDirectory() ? listar(caminho) : [caminho];
  });
}

const arquivos = listar(dist).sort();
let dados = '';
let tabela = '';
let total = 0;
arquivos.forEach((arquivo, i) => {
  const url = '/' + relative(dist, arquivo).split('\\').join('/');
  const gz = gzipSync(readFileSync(arquivo), { level: 9 });
  total += gz.length;
  const bytes = [];
  for (let j = 0; j < gz.length; j += 20) bytes.push(Array.from(gz.subarray(j, j + 20)).join(','));
  dados += `static const uint8_t PAGINA_${i}[]={\n${bytes.join(',\n')}};\n`;
  tabela += `  {"${url}","${tipos[extname(arquivo)] ?? 'text/plain'}",PAGINA_${i},${gz.length}},\n`;
});

writeFileSync(saida, `// Gerado por firmware/gerar-paginas.mjs a partir de interface/dist. Nao edite a mao.
#pragma once
#include <stdint.h>
#include <stddef.h>
struct Pagina{const char* caminho;const char* tipo;const uint8_t* dados;size_t tamanho;};
${dados}static const Pagina PAGINAS[]={
${tabela}};
`);
console.log(`${arquivos.length} arquivos, ${(total / 1024).toFixed(0)} KB compactados -> firmware/balloone/paginas.h`);
