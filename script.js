/* =====================================================
   CONFIGURAÇÃO DO SUPABASE
===================================================== */

const SUPABASE_URL = 'https://rpcjibjnppgsqlbyirmk.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_QvMO2ur-S1hw9YFFYMda9w_fw0nbZbA';

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);


/* =====================================================
   VARIÁVEIS E FUNÇÕES GERAIS
===================================================== */

let S = {
    veiculos: [],
    comb: [],
    cred: []
};

let ABA = 'painel';

const $ = id => document.getElementById(id);

const R = v => Number(v || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
});

const D = d => d
    ? String(d).split('-').reverse().join('/')
    : '';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}[c]));

const hoje = () => new Date().toISOString().slice(0, 10);

const placaFmt = p => String(p || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

const msgError = e =>
    e?.message || 'Não foi possível concluir a operação. Tente novamente.';


function erro(e) {
    console.error(e);
    alert(msgError(e));
}


async function query(q) {
    const { data, error } = await q;

    if (error) {
        throw error;
    }

    return data;
}


/* =====================================================
   LOGIN E AUTENTICAÇÃO
===================================================== */

function showLogin(msg = '') {
    $('appView').classList.add('hide');
    $('loginView').classList.remove('hide');

    $('loginTitle').textContent = 'Acesso restrito';

    $('loginSub').innerHTML =
        'Secretaria Municipal de Transporte<br>Conceição do Rio Verde - MG';

    $('loginMsg').textContent = msg;
}


$('loginBtn').onclick = async () => {
    const email = $('email').value.trim();
    const password = $('pw').value;
    const m = $('loginMsg');

    m.textContent = '';

    if (!email || !password) {
        m.textContent = 'Informe seu e-mail e sua senha.';
        return;
    }

    $('loginBtn').disabled = true;
    $('loginBtn').textContent = 'Entrando...';

    try {
        const { error } = await db.auth.signInWithPassword({
            email,
            password
        });

        if (error) {
            throw error;
        }

        await iniciar();

    } catch (e) {
        m.textContent = e.message || 'Falha no login.';

    } finally {
        $('loginBtn').disabled = false;
        $('loginBtn').textContent = 'Entrar';
    }
};


document.addEventListener('keydown', e => {
    if (
        e.key === 'Enter' &&
        !$('loginView').classList.contains('hide')
    ) {
        $('loginBtn').click();
    }
});


async function sair() {
    await db.auth.signOut();

    S = {
        veiculos: [],
        comb: [],
        cred: []
    };

    $('pw').value = '';
    $('email').value = '';

    showLogin();
}


/* =====================================================
   INICIALIZAÇÃO DO SISTEMA
===================================================== */

async function iniciar() {
    try {
        $('loginView').classList.add('hide');
        $('appView').classList.remove('hide');

        $('main').innerHTML =
            '<div class="card empty">Carregando dados da nuvem...</div>';

        await carregarDados();

        aba('painel');

    } catch (e) {
        $('appView').classList.add('hide');

        showLogin('Erro ao carregar dados: ' + msgError(e));
    }
}
/* =====================================================
   CARREGAMENTO DOS DADOS DO SUPABASE
===================================================== */

async function carregarDados() {
    const [vs, ms, cs, ks, us, ds] = await Promise.all([
        query(db.from('veiculos').select('*').order('placa')),
        query(db.from('manutencoes').select('*').order('data', { ascending: false })),
        query(db.from('abastecimentos').select('*').order('data', { ascending: false })),
        query(db.from('credenciados').select('*').order('nome')),
        query(db.from('movimentacoes_credenciados').select('*').order('data', { ascending: false })),
        query(db.from('documentos_veiculos').select('*').order('nome_arquivo'))
    ]);

    S.veiculos = vs.map(v => ({
        id: v.id,
        placa: v.placa,
        modelo: v.modelo,
        ano: v.ano,
        tipo: v.tipo,
        pneus: v.estado_pneus,
        geral: v.estado_geral,
        obs: v.observacoes || '',

        docs: ds
            .filter(d => d.veiculo_id === v.id)
            .map(d => ({
                id: d.id,
                nome: d.nome_arquivo,
                path: d.caminho_arquivo
            })),

        manut: ms
            .filter(m => m.veiculo_id === v.id)
            .map(m => ({
                id: m.id,
                data: m.data,
                tipo: m.tipo || '',
                item: m.descricao,
                valor: m.valor,
                obs: m.observacoes || ''
            }))
    }));

    S.comb = cs.map(c => ({
        id: c.id,
        veiculo_id: c.veiculo_id,
        placa: S.veiculos.find(v => v.id === c.veiculo_id)?.placa || '',
        data: c.data,
        valor: c.valor,
        litros: c.litros,
        obs: c.observacoes || ''
    }));

    S.cred = ks.map(c => {
        const mov = us.filter(u => u.credenciado_id === c.id);

        return {
            id: c.id,
            nome: c.nome,
            doc: c.documento || '',
            serv: c.servico || '',
            credito: Number(c.saldo_inicial || 0),

            creditos: mov
                .filter(u => u.tipo === 'credito')
                .map(u => ({
                    id: u.id,
                    valor: Number(u.valor),
                    data: u.data,
                    desc: u.descricao
                })),

            usos: mov
                .filter(u => u.tipo === 'utilizacao')
                .map(u => ({
                    id: u.id,
                    data: u.data,
                    desc: u.descricao,
                    placa: u.placa_veiculo || '',
                    valor: Number(u.valor)
                }))
        };
    });
}


/* =====================================================
   NAVEGAÇÃO ENTRE ABAS
===================================================== */


function render() {
    ({
        painel: vPainel,
        cadastro: vCadastro,
        frota: vFrota,
        manut: vManutencao,
        comb: vComb,
        cred: vCred
    })[ABA]();
}


$('nav').onclick = e => {
    if (e.target.dataset.t) {
        aba(e.target.dataset.t);
    }
};

function aba(t) {
    ABA = t;

    [...$('nav').children].forEach(b => {
        b.classList.toggle('on', b.dataset.t === t);
    });

    render();
}


/* =====================================================
   CÁLCULOS GERAIS
===================================================== */

const totalManut = v =>
    (v.manut || []).reduce((a, m) => a + Number(m.valor), 0);

const totalComb = p =>
    S.comb
        .filter(c => c.placa === p)
        .reduce((a, c) => a + Number(c.valor), 0);

const saldo = c =>
    Number(c.credito) +
    (c.creditos || []).reduce((a, x) => a + Number(x.valor), 0) -
    (c.usos || []).reduce((a, u) => a + Number(u.valor), 0);


/* =====================================================
   PAINEL GERAL
===================================================== */



function vPainel() {
  const credBaixo = S.cred.filter(c =>
    c.credito > 0 && saldo(c) / c.credito < 0.2
  );

  $('main').innerHTML = `
    <h2>Painel geral</h2>

    <div class="grid">
      <div class="card">
        <div class="note">Veículos cadastrados</div>
        <div class="stat">${S.veiculos.length}</div>
      </div>

      <div class="card">
        <div class="note">Gastos com manutenção</div>
        <div class="stat">${R(S.veiculos.reduce((a, v) =>
          a + (v.manut || []).reduce((b, m) => b + Number(m.valor || 0), 0), 0))}</div>
      </div>

      <div class="card">
        <div class="note">Gastos com combustível</div>
        <div class="stat">${R(S.comb.reduce((a, c) => a + Number(c.valor || 0), 0))}</div>
      </div>
    </div>

    <div class="card">
      <h3>Relatório Diário</h3>
      <p class="note">Gere um PDF com os gastos de manutenção e combustível por veículo.</p>

      <label>Selecione a data:</label>
      <input type="date" id="rel_data" value="${hoje()}">

      <button class="btn" onclick="gerarRelatorioDiario()">
        Gerar relatório em PDF
      </button>
    </div>

    <div class="card">
      <h3>Veículos que precisam de atenção</h3>
      ${S.veiculos.filter(v => v.pneus === 'Ruim' || v.geral === 'Ruim').length
        ? S.veiculos.filter(v => v.pneus === 'Ruim' || v.geral === 'Ruim')
            .map(v => `<p>${v.placa} - Verificar condições do veículo</p>`).join('')
        : '<p class="note">Nenhum veículo precisa de atenção.</p>'}
    </div>

    <div class="card">
      <h3>Credenciados com saldo baixo (menos de 20%)</h3>
      ${credBaixo.length
        ? credBaixo.map(c => `
            <p>
              <strong>${c.nome}</strong> —
              Resta ${R(saldo(c))} de ${R(c.credito)}
            </p>
          `).join('')
        : '<p class="note">Nenhum credenciado com saldo baixo.</p>'}
    </div>
  `;
}


/* =====================================================
   CADASTRO DE VEÍCULOS
===================================================== */

function vCadastro() {
    $('main').innerHTML = `
        <h2>Adicionar veículo</h2>

        <div class="card">

            <div class="grid">

                <div>
                    <label>Placa *</label>

                    <input
                        id="v_placa"
                        maxlength="8"
                        placeholder="ABC1D23"
                        style="text-transform:uppercase"
                    >
                </div>

                <div>
                    <label>Tipo</label>

                    <select id="v_tipo">
                        <option>Ônibus escolar</option>
                        <option>Van</option>
                        <option>Ambulância</option>
                        <option>Carro de passeio</option>
                        <option>Caminhão</option>
                        <option>Máquina</option>
                        <option>Outro</option>
                    </select>
                </div>

                <div>
                    <label>Condição dos pneus</label>

                    <select id="v_pneus">
                        <option>Bom</option>
                        <option>Regular</option>
                        <option>Ruim</option>
                    </select>
                </div>

                <div>
                    <label>Condição geral / peças</label>

                    <select id="v_geral">
                        <option>Bom</option>
                        <option>Regular</option>
                        <option>Ruim</option>
                    </select>
                </div>

            </div>

            <label>Observações sobre pneus e peças</label>
            <textarea id="v_obs"></textarea>

            <label>
                Documentos (CRLV, seguro, vistoria, etc.) — pode selecionar vários
            </label>

            <input
                type="file"
                id="v_docs"
                multiple
                accept=".pdf,image/*,.doc,.docx"
            >

            <button class="btn" onclick="addVeiculo()">
                Salvar veículo
            </button>

            <div class="msg" id="v_msg"></div>

        </div>
    `;
}


/* =====================================================
   SALVAR VEÍCULO
===================================================== */

async function addVeiculo() {
    const placa = placaFmt($('v_placa').value);
    const m = $('v_msg');

    if (!placa) {
        m.textContent = 'Informe a placa do veículo.';
        return;
    }

    if (S.veiculos.some(v => v.placa === placa)) {
        m.textContent = 'Essa placa já está cadastrada.';
        return;
    }

    try {
        const row = await query(
            db.from('veiculos').insert({
                placa,
                modelo: '',
                ano: null,
                tipo: $('v_tipo').value,
                estado_pneus: $('v_pneus').value,
                estado_geral: $('v_geral').value,
                observacoes: $('v_obs').value
            }).select().single()
        );

        for (const f of $('v_docs').files) {
            await enviarDocumento(row.id, f);
        }

        await carregarDados();
        aba('frota');

    } catch (e) {
        m.textContent = msgError(e);
    }
}


/* =====================================================
   ENVIO E ABERTURA DE DOCUMENTOS
===================================================== */

async function enviarDocumento(veiculoId, file) {
    const safe = file.name.replace(/[^\w.\-() ]/g, '_');

    const path = `${veiculoId}/${crypto.randomUUID()}_${safe}`;

    const { error: upErr } = await db.storage
        .from('documentos-veiculos')
        .upload(path, file, { upsert: false });

    if (upErr) {
        throw upErr;
    }

    const { error: metaErr } = await db
        .from('documentos_veiculos')
        .insert({
            veiculo_id: veiculoId,
            nome_arquivo: file.name,
            caminho_arquivo: path
        });

    if (metaErr) {
        await db.storage
            .from('documentos-veiculos')
            .remove([path]);

        throw metaErr;
    }
}


async function abrirDoc(id) {
    try {
        const d = S.veiculos
            .flatMap(v => v.docs)
            .find(x => x.id === id);

        if (!d) {
            throw new Error('Documento não encontrado.');
        }

        const { data, error } = await db.storage
            .from('documentos-veiculos')
            .createSignedUrl(d.path, 60);

        if (error) {
            throw error;
        }

        window.open(data.signedUrl, '_blank', 'noopener');

    } catch (e) {
        erro(e);
    }
}


/* =====================================================
   LISTAGEM DOS VEÍCULOS
===================================================== */


function vFrota() {
    const l = S.veiculos;

    $('main').innerHTML = `
        <h2>Veículos e histórico</h2>

        ${l.length ? `
            <div class="card">
                <input
                    id="busca"
                    placeholder="Buscar por placa..."
                    oninput="filtra()"
                >
            </div>
        ` : ''}

        <div id="lista"></div>
    `;

    filtra();
}


function filtra() {
    const q = ($('busca')?.value || '').toUpperCase();

    const l = S.veiculos.filter(v =>
        v.placa.toUpperCase().includes(q)
    );

    $('lista').innerHTML = l.map(v => {
        const manut = totalManut(v);
        const comb = totalComb(v.placa);
        const total = manut + comb;

        return `
            <div class="card">

                <div class="row" style="justify-content:space-between">
                    <h3 style="margin:0">
                        ${esc(v.placa)}
                    </h3>
                    <span class="note">${esc(v.tipo)}</span>
                </div>

                <div style="margin:15px 0">
                    Pneus:
                    <span class="tag ${esc(v.pneus)}">
                        ${esc(v.pneus)}
                    </span>

                    &nbsp; Condição geral / peças:

                    <span class="tag ${esc(v.geral)}">
                        ${esc(v.geral)}
                    </span>
                </div>

                ${v.obs ? `
                    <div class="note" style="margin-bottom:10px">
                        ${esc(v.obs)}
                    </div>
                ` : ''}

                <div class="stats" style="margin:10px 0">

                    <div class="stat">
                        <span>Gastos com manutenção</span>
                        <b>${R(manut)}</b>
                    </div>

                    <div class="stat">
                        <span>Gastos com combustível</span>
                        <b>${R(comb)}</b>
                    </div>

                    <div class="stat">
                        <span>Gasto total</span>
                        <b>${R(total)}</b>
                    </div>

                </div>

                <div style="margin-top:15px">
                    <b style="font-size:13px">Documentos do veículo</b>

                    <div style="margin-top:8px">
                        ${v.docs.length
                            ? v.docs.map(d => `
                                <a class="doc" onclick="abrirDoc('${d.id}')">
                                    ${esc(d.nome)}
                                </a>
                            `).join('')
                            : '<span class="note">Nenhum documento anexado.</span>'
                        }
                    </div>

                    <label style="display:inline-block;margin-top:10px">
                        <input
                            type="file"
                            multiple
                            style="display:none"
                            onchange="addDocs('${v.id}',this)"
                        >

                        <span class="btn sec sm" style="cursor:pointer;display:inline-block">
                            + Anexar documento
                        </span>
                    </label>
                </div>

                <div class="row" style="margin-top:15px">

                    <select
                        id="cp_${v.id}"
                        style="max-width:220px"
                        onchange="condicao('${v.id}')"
                    >
                        <option value="">Atualizar condição...</option>
                        <option value="pneus:Bom">Pneus: Bom</option>
                        <option value="pneus:Regular">Pneus: Regular</option>
                        <option value="pneus:Ruim">Pneus: Ruim</option>
                        <option value="geral:Bom">Geral: Bom</option>
                        <option value="geral:Regular">Geral: Regular</option>
                        <option value="geral:Ruim">Geral: Ruim</option>
                    </select>

                    <button
                        class="btn bad sm"
                        onclick="delVeiculo('${v.id}')"
                    >
                        Excluir veículo
                    </button>

                </div>

            </div>
        `;
    }).join('') || `
        <div class="card empty">
            ${S.veiculos.length
                ? 'Nenhum veículo encontrado.'
                : 'Nenhum veículo cadastrado ainda.'
            }
        </div>
    `;
}



/* =====================================================
   ATUALIZAR CONDIÇÃO DO VEÍCULO
===================================================== */

async function condicao(id) {
    const s = $('cp_' + id).value;

    if (!s) {
        return;
    }

    const [k, val] = s.split(':');

    const field = k === 'pneus'
        ? 'estado_pneus'
        : 'estado_geral';

    try {
        await query(
            db.from('veiculos')
                .update({ [field]: val })
                .eq('id', id)
        );

        await carregarDados();
        filtra();

    } catch (e) {
        erro(e);
    }
}


/* =====================================================
   ANEXAR DOCUMENTOS AO VEÍCULO
===================================================== */

async function addDocs(id, inp) {
    try {
        for (const f of inp.files) {
            await enviarDocumento(id, f);
        }

        await carregarDados();
        filtra();

    } catch (e) {
        erro(e);
    }
}


/* =====================================================
   REGISTRAR MANUTENÇÃO
===================================================== */


/* =====================================================
   ABA MANUTENÇÃO
===================================================== */

function vManutencao() {
    $('main').innerHTML = `
        <h2>Manutenção</h2>

        <div class="card">
            <h3>Registrar manutenção ou troca de peça</h3>

            ${S.veiculos.length ? `
                <div class="grid">

                    <div>
                        <label>Veículo / placa *</label>

                        <select id="m_veiculo">
                            <option value="">Selecione o veículo</option>

                            ${S.veiculos.map(v => `
                                <option value="${v.id}">
                                    ${esc(v.placa)} — ${esc(v.tipo)}
                                </option>
                            `).join('')}
                        </select>
                    </div>

                    <div>
                        <label>Data *</label>

                        <input
                            type="date"
                            id="m_data"
                            value="${hoje()}"
                        >
                    </div>

                    <div>
                        <label>Tipo de manutenção *</label>

                        <select id="m_tipo">
                            <option value="Troca">Troca de peça</option>
                            <option value="Reparo">Reparo / conserto</option>
                            <option value="Revisão">Revisão</option>
                            <option value="Outro">Outro</option>
                        </select>
                    </div>

                    <div>
                        <label>Peça ou serviço realizado *</label>

                        <input
                            id="m_descricao"
                            placeholder="Ex.: Troca de pneus, óleo, vela..."
                        >
                    </div>

                    <div>
                        <label>Valor gasto (R$) *</label>

                        <input
                            type="number"
                            step="0.01"
                            min="0"
                            id="m_valor"
                            placeholder="0,00"
                        >
                    </div>

                </div>

                <label>Observações</label>
                <textarea
                    id="m_obs"
                    placeholder="Informações adicionais..."
                ></textarea>

                <button class="btn" onclick="addManut()">
                    Salvar manutenção
                </button>

                <div class="msg" id="m_msg"></div>

            ` : `
                <div class="empty">
                    Cadastre um veículo antes de registrar uma manutenção.
                </div>
            `}
        </div>
    `;
}


/* =====================================================
   SALVAR MANUTENÇÃO
===================================================== */

async function addManut() {
    const veiculoId = $('m_veiculo').value;
    const data = $('m_data').value;
    const tipo = $('m_tipo').value;
    const descricao = $('m_descricao').value.trim();
    const valor = parseFloat($('m_valor').value);
    const observacoes = $('m_obs').value;

    const m = $('m_msg');

    if (!veiculoId || !data || !descricao || isNaN(valor) || valor < 0) {
        m.textContent = 'Preencha todos os campos obrigatórios corretamente.';
        return;
    }

    try {
        await query(
            db.from('manutencoes').insert({
                veiculo_id: veiculoId,
                data,
                tipo,
                descricao,
                valor,
                observacoes
            })
        );

        await carregarDados();

        vManutencao();

        alert('Manutenção registrada com sucesso!');

    } catch (e) {
        m.textContent = msgError(e);
    }
}



/* =====================================================
   EXCLUIR MANUTENÇÃO
===================================================== */

async function delManut(vid, mid) {
    if (!confirm('Apagar este registro?')) {
        return;
    }

    try {
        await query(
            db.from('manutencoes')
                .delete()
                .eq('id', mid)
        );

        await carregarDados();
        filtra();

    } catch (e) {
        erro(e);
    }
}


/* =====================================================
   EXCLUIR VEÍCULO
===================================================== */

async function delVeiculo(id) {
    if (!confirm('Excluir este veículo e todo o histórico dele?')) {
        return;
    }

    try {
        const docs = S.veiculos.find(v => v.id === id)?.docs || [];

        if (docs.length) {
            const paths = docs.map(d => d.path);

            const { error } = await db.storage
                .from('documentos-veiculos')
                .remove(paths);

            if (error) {
                throw error;
            }

            await query(
                db.from('documentos_veiculos')
                    .delete()
                    .eq('veiculo_id', id)
            );
        }

        await query(
            db.from('manutencoes')
                .delete()
                .eq('veiculo_id', id)
        );

        await query(
            db.from('abastecimentos')
                .delete()
                .eq('veiculo_id', id)
        );

        await query(
            db.from('veiculos')
                .delete()
                .eq('id', id)
        );

        await carregarDados();
        vFrota();

    } catch (e) {
        erro(e);
    }
}
/* =====================================================
   CONTROLE DE COMBUSTÍVEL
===================================================== */

function vComb() {
    const mes = hoje().slice(0, 7);

    const tm = S.comb
        .filter(c => c.data.startsWith(mes))
        .reduce((a, c) => a + Number(c.valor), 0);

    const tt = S.comb.reduce(
        (a, c) => a + Number(c.valor),
        0
    );

    $('main').innerHTML = `
        <h2>Controle de combustível</h2>

        <div class="stats">
            <div class="stat">
                <span>Gasto no mês atual</span>
                <b>${R(tm)}</b>
            </div>

            <div class="stat">
                <span>Gasto total registrado</span>
                <b>${R(tt)}</b>
            </div>
        </div>

        <div class="card">
            <h3>Novo abastecimento</h3>

            <div class="grid">

                <div>
                    <label>Placa *</label>

                    <input
                        id="c_placa"
                        list="placas"
                        placeholder="ABC1D23"
                        style="text-transform:uppercase"
                    >

                    <datalist id="placas">
                        ${S.veiculos.map(v => `
                            <option value="${esc(v.placa)}">
                        `).join('')}
                    </datalist>
                </div>

                <div>
                    <label>Data *</label>
                    <input
                        type="date"
                        id="c_data"
                        value="${hoje()}"
                    >
                </div>

                <div>
                    <label>Valor (R$) *</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        id="c_valor"
                    >
                </div>

                <div>
                    <label>Litros (opcional)</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        id="c_litros"
                    >
                </div>

            </div>

            <button class="btn" onclick="addComb()">
                Registrar
            </button>

            <div class="msg" id="c_msg"></div>
        </div>

        <div class="card">
            <h3>Registros</h3>

            <div class="row">
                <input
                    id="c_f"
                    placeholder="Filtrar por placa"
                    style="max-width:220px"
                    oninput="tabComb()"
                >
            </div>

            <div class="tw" id="c_tab"></div>
        </div>
    `;

    tabComb();
}


/* =====================================================
   REGISTRAR ABASTECIMENTO
===================================================== */

async function addComb() {
    const placa = placaFmt($('c_placa').value);
    const valor = parseFloat($('c_valor').value);
    const m = $('c_msg');

    const v = S.veiculos.find(x => x.placa === placa);

    if (!placa || isNaN(valor) || !$('c_data').value) {
        m.textContent = 'Preencha placa, data e valor.';
        return;
    }

    if (!v) {
        m.textContent = 'Cadastre o veículo antes de registrar o abastecimento.';
        return;
    }

    try {
        await query(
            db.from('abastecimentos').insert({
                veiculo_id: v.id,
                data: $('c_data').value,
                valor,
                litros: $('c_litros').value
                    ? Number($('c_litros').value)
                    : null
            })
        );

        await carregarDados();
        vComb();

    } catch (e) {
        m.textContent = msgError(e);
    }
}


/* =====================================================
   TABELA DE ABASTECIMENTOS
===================================================== */

function tabComb() {
    const f = placaFmt($('c_f')?.value || '');

    const l = S.comb
        .filter(c => c.placa.includes(f))
        .sort((a, b) => b.data.localeCompare(a.data));

    const tot = l.reduce(
        (a, c) => a + Number(c.valor),
        0
    );

    $('c_tab').innerHTML = `
        <table>
            <thead>
                <tr>
                    <th>Data</th>
                    <th>Placa</th>
                    <th>Tipo</th>
                    <th>Litros</th>
                    <th>Valor</th>
                    <th></th>
                </tr>
            </thead>

            <tbody>
                ${l.map(c => {
                    const v = S.veiculos.find(
                        x => x.id === c.veiculo_id
                    );

                    return `
                        <tr>
                            <td>${D(c.data)}</td>
                            <td>${esc(c.placa)}</td>
                            <td>${esc(v?.tipo || '—')}</td>
                            <td>${c.litros ?? '—'}</td>
                            <td>${R(c.valor)}</td>

                            <td>
                                <button
                                    class="btn bad sm"
                                    onclick="delComb('${c.id}')"
                                >
                                    x
                                </button>
                            </td>
                        </tr>
                    `;
                }).join('') || `
                    <tr>
                        <td colspan="6" class="empty">
                            Sem registros.
                        </td>
                    </tr>
                `}
            </tbody>

            ${l.length ? `
                <tfoot>
                    <tr>
                        <th colspan="4">
                            Total${f ? ' (filtrado)' : ''}
                        </th>

                        <th colspan="2">${R(tot)}</th>
                    </tr>
                </tfoot>
            ` : ''}
        </table>
    `;
}


/* =====================================================
   EXCLUIR ABASTECIMENTO
===================================================== */

async function delComb(id) {
    if (!confirm('Apagar este registro?')) {
        return;
    }

    try {
        await query(
            db.from('abastecimentos')
                .delete()
                .eq('id', id)
        );

        await carregarDados();
        vComb();

    } catch (e) {
        erro(e);
    }
}


/* =====================================================
   CREDENCIADOS
===================================================== */

function vCred() {
    $('main').innerHTML = `
        <h2>Credenciados</h2>

        <div class="card">
            <h3>Novo credenciado</h3>

            <div class="grid">

                <div>
                    <label>Nome / empresa *</label>
                    <input id="k_nome">
                </div>

                <div>
                    <label>CNPJ / CPF</label>
                    <input id="k_doc">
                </div>

                <div>
                    <label>Crédito total (R$) *</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        id="k_cred"
                    >
                </div>

                <div>
                    <label>Serviço prestado</label>
                    <input
                        id="k_serv"
                        placeholder="Ex.: Oficina mecânica"
                    >
                </div>

            </div>

            <button class="btn" onclick="addCred()">
                Cadastrar
            </button>

            <div class="msg" id="k_msg"></div>
        </div>

        ${S.cred.map(c => {
            const s = saldo(c);

            const p = c.credito > 0
                ? Math.max(0, s / c.credito * 100)
                : 0;

            return `
                <div class="card">

                    <div class="row" style="justify-content:space-between">

                        <h3 style="margin:0">
                            ${esc(c.nome)}
                        </h3>

                        <span class="note">
                            ${esc(c.serv)}
                            ${c.doc ? '• ' + esc(c.doc) : ''}
                        </span>

                    </div>

                    <div class="stats" style="margin:12px 0 6px">

                        <div class="stat">
                            <span>Crédito inicial</span>
                            <b>${R(c.credito)}</b>
                        </div>

                        <div class="stat">
                            <span>Já utilizado</span>

                            <b>
                                ${R(
                                    c.credito +
                                    (c.creditos || []).reduce(
                                        (a, x) => a + Number(x.valor),
                                        0
                                    ) - s
                                )}
                            </b>
                        </div>

                        <div class="stat">
                            <span>Saldo disponível</span>

                            <b style="color:${p < 20 ? 'var(--bad)' : 'var(--ok)'}">
                                ${R(s)}
                            </b>
                        </div>

                    </div>

                    <div class="bar">
                        <i
                            style="
                                width:${Math.min(100, p)}%;
                                background:${p < 20
                                    ? 'var(--bad)'
                                    : p < 50
                                        ? 'var(--warn)'
                                        : 'var(--ok)'
                                };
                            "
                        ></i>
                    </div>

                    <div class="note">
                        ${p.toFixed(1)}% do crédito inicial ainda disponível
                    </div>

                    <div class="tw" style="margin-top:10px">

                        <table>
                            <thead>
                                <tr>
                                    <th>Data</th>
                                    <th>Descrição do serviço</th>
                                    <th>Veículo</th>
                                    <th>Valor</th>
                                    <th></th>
                                </tr>
                            </thead>

                            <tbody>
                                ${(c.usos || []).map(u => `
                                    <tr>
                                        <td>${D(u.data)}</td>
                                        <td>${esc(u.desc)}</td>
                                        <td>${esc(u.placa || '—')}</td>
                                        <td>${R(u.valor)}</td>

                                        <td>
                                            <button
                                                class="btn bad sm"
                                                onclick="delUso('${c.id}','${u.id}')"
                                            >
                                                x
                                            </button>
                                        </td>
                                    </tr>
                                `).join('') || `
                                    <tr>
                                        <td colspan="5" class="empty">
                                            Nenhum uso registrado.
                                        </td>
                                    </tr>
                                `}
                            </tbody>
                        </table>

                    </div>

                    <div class="grid">

                        <div>
                            <label>Data</label>

                            <input
                                type="date"
                                id="u_d_${c.id}"
                                value="${hoje()}"
                            >
                        </div>

                        <div>
                            <label>Descrição do serviço</label>
                            <input id="u_s_${c.id}">
                        </div>

                        <div>
                            <label>Placa (opcional)</label>

                            <input
                                id="u_p_${c.id}"
                                list="placas2"
                                style="text-transform:uppercase"
                            >
                        </div>

                        <div>
                            <label>Valor (R$)</label>

                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                id="u_v_${c.id}"
                            >
                        </div>

                    </div>

                    <div class="row">

                        <button
                            class="btn sm"
                            style="margin-top:12px"
                            onclick="addUso('${c.id}')"
                        >
                            Descontar do crédito
                        </button>

                        <button
                            class="btn sec sm"
                            style="margin-top:12px"
                            onclick="addCredito('${c.id}')"
                        >
                            Aumentar crédito
                        </button>

                        <button
                            class="btn bad sm"
                            style="margin-top:12px"
                            onclick="delCred('${c.id}')"
                        >
                            Excluir
                        </button>

                    </div>

                </div>
            `;
        }).join('') || `
            <div class="card empty">
                Nenhum credenciado cadastrado.
            </div>
        `}

        <datalist id="placas2">
            ${S.veiculos.map(v => `
                <option value="${esc(v.placa)}">
            `).join('')}
        </datalist>
    `;
}


/* =====================================================
   CADASTRAR CREDENCIADO
===================================================== */

async function addCred() {
    const nome = $('k_nome').value.trim();
    const cr = parseFloat($('k_cred').value);

    if (!nome || isNaN(cr)) {
        $('k_msg').textContent = 'Informe nome e crédito total.';
        return;
    }

    try {
        await query(
            db.from('credenciados').insert({
                nome,
                documento: $('k_doc').value,
                servico: $('k_serv').value,
                saldo_inicial: cr
            })
        );

        await carregarDados();
        vCred();

    } catch (e) {
        $('k_msg').textContent = msgError(e);
    }
}


/* =====================================================
   REGISTRAR UTILIZAÇÃO DE CRÉDITO
===================================================== */

async function addUso(id) {
    const c = S.cred.find(x => x.id === id);

    const v = parseFloat($('u_v_' + id).value);
    const d = $('u_s_' + id).value.trim();

    if (!d || isNaN(v) || v <= 0) {
        alert('Informe a descrição e o valor.');
        return;
    }

    if (
        v > saldo(c) &&
        !confirm(
            'Esse valor é maior que o saldo disponível (' +
            R(saldo(c)) +
            '). Registrar mesmo assim?'
        )
    ) {
        return;
    }

    try {
        await query(
            db.from('movimentacoes_credenciados').insert({
                credenciado_id: id,
                data: $('u_d_' + id).value || hoje(),
                descricao: d,
                placa_veiculo: placaFmt($('u_p_' + id).value),
                valor: v,
                tipo: 'utilizacao'
            })
        );

        await carregarDados();
        vCred();

    } catch (e) {
        erro(e);
    }
}


/* =====================================================
   ADICIONAR CRÉDITO
===================================================== */

async function addCredito(id) {
    const v = parseFloat(
        prompt('Quanto deseja ADICIONAR ao crédito? (R$)')
    );

    if (isNaN(v) || v <= 0) {
        return;
    }

    try {
        await query(
            db.from('movimentacoes_credenciados').insert({
                credenciado_id: id,
                data: hoje(),
                descricao: 'Crédito adicionado',
                placa_veiculo: null,
                valor: v,
                tipo: 'credito'
            })
        );

        await carregarDados();
        vCred();

    } catch (e) {
        erro(e);
    }
}


/* =====================================================
   EXCLUIR UTILIZAÇÃO DE CRÉDITO
===================================================== */

async function delUso(cid, uid_) {
    if (!confirm('Apagar este lançamento? O valor volta para o saldo.')) {
        return;
    }

    try {
        await query(
            db.from('movimentacoes_credenciados')
                .delete()
                .eq('id', uid_)
        );

        await carregarDados();
        vCred();

    } catch (e) {
        erro(e);
    }
}


/* =====================================================
   EXCLUIR CREDENCIADO
===================================================== */

async function delCred(id) {
    if (!confirm('Excluir este credenciado e todo o histórico dele?')) {
        return;
    }

    try {
        await query(
            db.from('movimentacoes_credenciados')
                .delete()
                .eq('credenciado_id', id)
        );

        await query(
            db.from('credenciados')
                .delete()
                .eq('id', id)
        );

        await carregarDados();
        vCred();

    } catch (e) {
        erro(e);
    }
}


/* =====================================================
   BACKUP — EXPORTAR DADOS
===================================================== */

function exportar() {
    const b = new Blob(
        [JSON.stringify(S, null, 2)],
        { type: 'application/json' }
    );

    const a = document.createElement('a');

    a.href = URL.createObjectURL(b);
    a.download = 'backup-transporte-' + hoje() + '.json';

    a.click();

    URL.revokeObjectURL(a.href);
}


/* =====================================================
   BACKUP — IMPORTAR E RESTAURAR DADOS
===================================================== */

async function importar(inp) {
    const f = inp.files[0];

    if (!f) {
        return;
    }

    try {
        const d = JSON.parse(await f.text());

        if (
            !Array.isArray(d.veiculos) ||
            !Array.isArray(d.comb) ||
            !Array.isArray(d.cred)
        ) {
            throw new Error('Arquivo de backup inválido.');
        }

        if (!confirm(
            'A restauração substituirá TODOS os cadastros atuais na nuvem. Esta ação não pode ser desfeita. Continuar?'
        )) {
            return;
        }

        $('main').innerHTML = `
            <div class="card empty">
                Restaurando backup na nuvem...
            </div>
        `;

        const vazio = '00000000-0000-0000-0000-000000000000';

        const paths = (d.veiculos || [])
            .flatMap(v => (v.docs || []).map(x => x.path).filter(Boolean));

        await query(
            db.from('documentos_veiculos')
                .delete()
                .neq('id', vazio)
        );

        await query(
            db.from('manutencoes')
                .delete()
                .neq('id', vazio)
        );

        await query(
            db.from('abastecimentos')
                .delete()
                .neq('id', vazio)
        );

        await query(
            db.from('movimentacoes_credenciados')
                .delete()
                .neq('id', vazio)
        );

        await query(
            db.from('veiculos')
                .delete()
                .neq('id', vazio)
        );

        await query(
            db.from('credenciados')
                .delete()
                .neq('id', vazio)
        );

        const idVeiculo = new Map();
        const porPlaca = new Map();


        /* Restaurar veículos */

        for (const v of d.veiculos) {
            const row = await query(
                db.from('veiculos').insert({
                    placa: placaFmt(v.placa),
                    modelo: '',
                    ano: null,
                    tipo: v.tipo || 'Outro',
                    estado_pneus: v.pneus || 'Bom',
                    estado_geral: v.geral || 'Bom',
                    observacoes: v.obs || ''
                }).select().single()
            );

            idVeiculo.set(v.id, row.id);
            porPlaca.set(placaFmt(v.placa), row.id);

            for (const doc of (v.docs || [])) {
                if (doc.path) {
                    await query(
                        db.from('documentos_veiculos').insert({
                            veiculo_id: row.id,
                            nome_arquivo: doc.nome || 'Documento',
                            caminho_arquivo: doc.path
                        })
                    );
                }
            }

            for (const m of (v.manut || [])) {
                await query(
                    db.from('manutencoes').insert({
                        veiculo_id: row.id,
                        data: m.data || hoje(),
                        tipo: m.tipo || '',
                        descricao: m.item || m.descricao || '',
                        valor: Number(m.valor || 0),
                        observacoes: m.obs || m.observacoes || ''
                    })
                );
            }
        }


        /* Restaurar abastecimentos */

        for (const c of d.comb) {
            const vid = porPlaca.get(placaFmt(c.placa));

            if (!vid) {
                continue;
            }

            await query(
                db.from('abastecimentos').insert({
                    veiculo_id: vid,
                    data: c.data || hoje(),
                    valor: Number(c.valor || 0),
                    litros: c.litros
                        ? Number(c.litros)
                        : null,
                    observacoes: c.obs || ''
                })
            );
        }


        /* Restaurar credenciados */

        for (const c of d.cred) {
            const row = await query(
                db.from('credenciados').insert({
                    nome: c.nome || '',
                    documento: c.doc || c.documento || '',
                    servico: c.serv || c.servico || '',
                    saldo_inicial: Number(c.credito || c.saldo_inicial || 0)
                }).select().single()
            );

            for (const u of (c.usos || [])) {
                await query(
                    db.from('movimentacoes_credenciados').insert({
                        credenciado_id: row.id,
                        data: u.data || hoje(),
                        descricao: u.desc || u.descricao || '',
                        placa_veiculo: u.placa || u.placa_veiculo || null,
                        valor: Number(u.valor || 0),
                        tipo: 'utilizacao'
                    })
                );
            }

            for (const cr of (c.creditos || [])) {
                await query(
                    db.from('movimentacoes_credenciados').insert({
                        credenciado_id: row.id,
                        data: cr.data || hoje(),
                        descricao: cr.desc || 'Crédito adicionado',
                        placa_veiculo: null,
                        valor: Number(cr.valor || 0),
                        tipo: 'credito'
                    })
                );
            }
        }

        await carregarDados();
        aba('painel');

        alert(
            'Backup restaurado. Se o arquivo era do sistema antigo, os documentos anexados não são incluídos nele.'
        );

    } catch (e) {
        erro(e);

        try {
            await carregarDados();
            aba('painel');
        } catch (_) {
            // Não foi possível recarregar os dados.
        }

    } finally {
        inp.value = '';
    }
}


/* =====================================================
   INICIALIZAÇÃO E CONTROLE DE SESSÃO
===================================================== */

(async () => {
    const {
        data: { session },
        error
    } = await db.auth.getSession();

    if (error) {
        showLogin(msgError(error));
        return;
    }

    if (session) {
        await iniciar();
    } else {
        showLogin();
    }

    db.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') {
            S = {
                veiculos: [],
                comb: [],
                cred: []
            };

            showLogin();
        }
    });
})();

function gerarRelatorioDiario() {
  const data = document.getElementById('rel_data').value;

  if (!data) {
    alert('Selecione uma data.');
    return;
  }

  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert('Não foi possível carregar a biblioteca de PDF. Verifique sua conexão.');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  let totalManutencao = 0;
  let totalCombustivel = 0;
  let totalGeral = 0;

  const veiculos = S.veiculos.map(v => {
    const manutencoes = (v.manut || []).filter(m => m.data === data);
    const abastecimentos = S.comb.filter(c =>
      c.veiculo_id === v.id && c.data === data
    );

    const manutencao = manutencoes.reduce(
      (s, m) => s + Number(m.valor || 0), 0
    );

    const combustivel = abastecimentos.reduce(
      (s, c) => s + Number(c.valor || 0), 0
    );

    return {
      placa: v.placa,
      manutencao,
      combustivel,
      total: manutencao + combustivel,
      possuiLancamentos: manutencoes.length > 0 || abastecimentos.length > 0
    };
  }).filter(v => v.possuiLancamentos);

  const moeda = valor => Number(valor).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });

  doc.setFontSize(15);
  doc.text('SECRETARIA MUNICIPAL DE TRANSPORTE', 105, 18, { align: 'center' });

  doc.setFontSize(11);
  doc.text('Conceição do Rio Verde - MG', 105, 25, { align: 'center' });

  doc.setFontSize(14);
  doc.text('RELATÓRIO DIÁRIO DE DESPESAS', 105, 40, { align: 'center' });

  doc.setFontSize(11);
  doc.text(`Data: ${data.split('-').reverse().join('/')}`, 14, 52);

  let y = 65;

  doc.setFont(undefined, 'bold');
  doc.text('Placa', 14, y);
  doc.text('Manutenção', 65, y);
  doc.text('Combustível', 115, y);
  doc.text('Total', 165, y);
  doc.line(14, y + 3, 196, y + 3);

  doc.setFont(undefined, 'normal');
  y += 12;

  if (veiculos.length === 0) {
    doc.text('Nenhum gasto registrado nesta data.', 14, y);
  } else {
    veiculos.forEach(v => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }

      doc.text(String(v.placa || '-'), 14, y);
      doc.text(moeda(v.manutencao), 65, y);
      doc.text(moeda(v.combustivel), 115, y);
      doc.text(moeda(v.total), 165, y);

      totalManutencao += v.manutencao;
      totalCombustivel += v.combustivel;
      totalGeral += v.total;

      y += 10;
    });
  }

  if (y > 245) {
    doc.addPage();
    y = 20;
  }

  y += 8;
  doc.line(14, y, 196, y);
  y += 10;

  doc.setFont(undefined, 'bold');
  doc.text('TOTAIS GERAIS', 14, y);
  y += 9;

  doc.setFont(undefined, 'normal');
  doc.text(`Manutenção: ${moeda(totalManutencao)}`, 14, y);
  y += 8;
  doc.text(`Combustível: ${moeda(totalCombustivel)}`, 14, y);
  y += 8;

  doc.setFont(undefined, 'bold');
  doc.text(`TOTAL GERAL: ${moeda(totalGeral)}`, 14, y);

  doc.save(`relatorio-diario-${data}.pdf`);
}
