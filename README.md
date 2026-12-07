# Plataforma de Gestão e Planejamento Acadêmico Universitário

Estudantes universitários lidam com horários, avaliações, notas e faltas espalhados por vários lugares. A plataforma reúne essas informações por semestre e disciplina para ajudar no planejamento da rotina acadêmica.

A **disciplina** é o recurso principal. Nesta etapa, o estudante cadastra semestres, organiza as disciplinas em cada período e informa a carga horária, a média mínima e o limite de faltas de cada matéria. Esses dados serão usados depois nos cálculos de aprovação e frequência.

## Como rodar no Windows

Use Python 3.11 ou superior e Node.js compatível com Vite 8, como Node.js 22.12 ou uma versão LTS mais recente. Execute os comandos a partir da raiz do projeto no PowerShell.

No primeiro terminal, instale as dependências do backend e inicie a API.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Em um segundo terminal aberto na raiz, instale as dependências do frontend e inicie a interface.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Abra [a interface](http://127.0.0.1:5173) ou [a documentação interativa da API](http://127.0.0.1:8000/docs). A primeira inicialização do backend cria o arquivo local `backend/academico.sqlite3`. Os registros permanecem no arquivo entre execuções.

## Como experimentar

1. Abra **Semestres**, crie o período `2026.2` e informe as datas de início e fim.
2. Abra **Disciplinas** e cadastre **Estruturas de Dados**, vinculada ao semestre. Um exemplo de configuração é 60 horas-aula, média 7 e limite de faltas de 25%.
3. Edite o nome da disciplina e recarregue a página para conferir a persistência.
4. Tente excluir o semestre com a disciplina cadastrada. A interface informa por que o semestre está protegido.
5. Exclua a disciplina de exemplo e recarregue a lista para conferir a remoção.

## Agenda semanal

Abra **Agenda** para consultar os eventos de segunda a domingo. Use as setas para trocar de semana ou **Hoje** para voltar à semana atual. Em **Agendar evento**, escolha a categoria, os horários e, se quiser, a disciplina. No celular, os eventos aparecem agrupados por dia.

Compromissos sobrepostos são listados antes de salvar. Você pode mudar os horários ou escolher **Salvar mesmo assim**. Um compromisso que começa exatamente quando outro termina pode ser salvo normalmente. O calendário mostra os horários no fuso do seu dispositivo, e o SQLite os guarda em UTC.

Em **Disciplinas → Horários**, informe o dia da semana e as horas de início e término. A Agenda calcula as ocorrências de cada horário dentro das datas do semestre, inclusive o último dia quando corresponde ao dia da aula. Editar ou excluir o horário atualiza toda a série. As aulas usam o fuso cadastrado e permanecem no histórico do semestre.

Em **Avaliações**, escolha uma disciplina, marque a data e informe a nota máxima e o peso. Deixe a nota obtida em branco enquanto estiver pendente. As avaliações entram na Agenda e o resumo mostra a média atual de 0 a 10 e a nota necessária para alcançar a média mínima com as avaliações cadastradas. Pesos iguais produzem a média simples das notas normalizadas.

A **Visão geral** reúne a miniagenda, as aulas da semana, as provas dos próximos sete dias e os alertas de notas. A média geral é a média das médias atuais das disciplinas ativas que já têm alguma nota.

## API e banco de dados

| Operação | Método e endereço | Resposta |
| --- | --- | --- |
| Listar | `GET /api/disciplinas` | `200` |
| Buscar por ID | `GET /api/disciplinas/{id}` | `200` ou `404` |
| Criar | `POST /api/disciplinas` | `201`, `404` para semestre inexistente ou `422` para entrada inválida |
| Editar | `PUT /api/disciplinas/{id}` | `200`, `404` ou `422` |
| Excluir | `DELETE /api/disciplinas/{id}` | `204` ou `404` |

A listagem aceita `?semestre_id=1` para filtrar a resposta. Semestres seguem as mesmas operações em `/api/semestres`. Excluir um semestre vinculado a uma disciplina retorna `409`.

A agenda segue as operações de CRUD em `/api/eventos`. A listagem exige `inicio` e `fim` no formato ISO 8601 com fuso. Ela retorna compromissos que atravessam qualquer parte do intervalo solicitado. Nas operações de criação e edição, um conflito retorna `409` com os eventos sobrepostos. A confirmação reenvia os IDs em `conflitos_confirmados`. Excluir uma disciplina mantém os eventos na agenda e limpa o vínculo com ela.

A listagem da Agenda combina os eventos manuais, as avaliações e as ocorrências dos horários. Para confirmar conflitos, use a `chave` apresentada em cada ocorrência de aula ou avaliação e o `id` numérico dos eventos manuais. Horários são listados e criados em `/api/disciplinas/{id}/horarios` e editados ou excluídos em `/api/horarios/{id}`. A listagem `/api/avaliacoes?disciplina_id={id}` inclui avaliações e resumo das notas. `/api/visao-geral` recebe `inicio`, `fim` e `agora` para calcular o painel.

O React monta a interface e envia as solicitações à API. O Vite encaminha chamadas de `/api` ao backend durante a execução local. O FastAPI recebe a solicitação, o Pydantic valida os campos e o SQLAlchemy consulta ou altera o SQLite. A chave estrangeira `disciplinas.semestre_id` exige que toda disciplina tenha um semestre existente.

## Testes

Na raiz do projeto, com o ambiente virtual já criado, execute os comandos abaixo. Os testes usam bancos temporários.

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
Set-Location backend
..\.venv\Scripts\python.exe -m pytest -q
```

Para verificar a compilação da interface, execute `npm.cmd run build` dentro de `frontend`.

## Uso de IA

Primeiro, usei o ChatGPT para explorar temas e amadurecer a proposta da plataforma. Depois, usei o Codex para transformar a ideia em um plano de implementação, criar a primeira versão do CRUD de semestres e disciplinas e preparar os testes de validação, relacionamento e persistência. O roteiro de execução acima serve para reproduzir e conferir o fluxo.

Esta versão é para uso local com um perfil único. Autenticação, frequência, exceções individuais às aulas recorrentes e visão mensal da agenda fazem parte das próximas etapas.
