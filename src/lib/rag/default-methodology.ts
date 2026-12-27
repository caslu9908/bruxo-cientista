export const DEFAULT_METHODOLOGY_FILENAME = '00_guia_base_evidencia.md';

export const DEFAULT_METHODOLOGY_CONTENT = `# Guia Base de Metodologia Científica e Interpretação de Evidências

Este documento inicial estabelece critérios fundamentais de leitura crítica que o Bruxo Cientista utiliza até que (e em conjunto com) os materiais próprios do usuário sejam adicionados nesta base.

## 1. Pergunta Norteadora (PICO / PECO)
- Todo estudo intervencional deve ser traduzido em **P**opulação, **I**ntervenção, **C**omparador e **O**utcome (desfecho).
- Estudos observacionais usam **E**xposição no lugar de Intervenção (PECO).
- Avalie se o desfecho primário é **clínico/relevante para o paciente** (desfecho duro: mortalidade, eventos cardiovasculares, função física, perda de peso sustentada) ou apenas **substituto** (surrogate: marcador bioquímico agudo, expressão gênica, mudança transitória em biomarcador).

## 2. Hierarquia da Evidência (com Nuance!)
- A pirâmide tradicional ordena: Revisões Sistemáticas e Meta-análises de ECRs > ECRs bem conduzidos > Coortes prospectivas > Caso-controle > Transversais > Séries/Relatos de caso > Opinião de especialista / Estudos em animais ou *in vitro*.
- **Regra crítica (nuance GRADE):** O rótulo do desenho não garante qualidade. Uma meta-análise cheia de estudos enviesados, heterogeneidade inexplicada ($I^2 > 75\\%$) e viés de publicação pode ser **inferior** a um único ECR grande, duplo-cego, pré-registrado e de baixo risco de viés.
- Sempre avalie a **certeza da evidência** (risco de viés, inconsistência, evidência indireta, imprecisão e viés de publicação).

## 3. Amostra, Poder Estatístico e Validade Externa
- Amostras pequenas ($n$ reduzido) aumentam a chance de erro tipo II (falso negativo) e também **inflacionam o tamanho do efeito** quando atingem significância estatística (Winner's Curse / erro tipo M).
- Verifique critérios de inclusão/exclusão: atletas de elite vs. sedentários, homens jovens vs. mulheres na menopausa, pacientes altamente selecionados vs. vida real. Isso define a **validade externa (generalização)**.

## 4. Risco de Viés e Integridade Científica
- **Randomização e sigilo de alocação:** A sequência aleatória foi verdadeiramente ocultada até a entrada do participante?
- **Cegamento:** Participantes, aplicadores e avaliadores de desfecho estavam cegados? (Especialmente crítico em desfechos subjetivos como dor, fome ou humor).
- **Perdas de seguimento (atrito):** Perdas > 20% ou assimétricas entre os grupos comprometem gravemente o estudo. Houve análise por **intenção de tratar (ITT)**?
- **Pré-registro e troca de desfecho:** O estudo foi registrado (ClinicalTrials.gov, OSF, PROSPERO) antes da coleta? O desfecho primário publicado bate com o registrado?
- **Conflitos de interesse e financiamento:** Quem financiou? Como o financiador participou do desenho, análise ou escrita? (Atenção especial ao viés de financiamento e **spin** na conclusão).
- **Sinais de p-hacking / HARKing:** Múltiplos testes sem correção, foco repentino em subgrupo não pré-especificado, valores de $p$ aglomerados logo abaixo de $0,05$.

## 5. Significância Estatística vs. Relevância Clínica/Prática
- Um valor de $p < 0,05$ **não** mede magnitude do efeito, **não** mede importância clínica e **não** é a probabilidade de a hipótese nula ser verdadeira.
- Exija sempre: **tamanho de efeito** (diferença absoluta, diferença relativa, NNT/NNH, Cohen's *d*, Hedges' *g*, HR, OR, RR) + **Intervalo de Confiança de 95% (IC 95%)**.
- Diferencie **risco relativo** de **risco absoluto**: uma redução relativa de 50% pode representar apenas 1% de redução absoluta (NNT = 100).
- Pergunte sempre: o efeito observado supera a **Diferença Mínima Clinicamente Importante (MCID)**?

## 6. Causalidade vs. Correlação
- Estudos observacionais dificilmente provam causalidade por causa de **confundidores residuais** e **causalidade reversa**.
- Utilize critérios de Bradford Hill como heurística (força, consistência, temporalidade, gradiente dose-resposta, plausibilidade biológica, coerência), sem nunca tratar associação isolada como prova definitiva.

## 7. Princípios para Divulgação Científica Responsável
- Comunique o grau de **incerteza** explicitamente.
- Nunca extrapole resultados de roedores, células ou estudos agudos de 1 dia para recomendações clínicas crônicas.
- Diferencie "evidência sugere", "evidência robusta demonstra" e "não há evidência suficiente ainda".
- Prefira explicar o *mecanismo e o limite* em vez de manchetes absolutistas ("comido X causa Y", "cura definitiva", "estudo prova que").`;
