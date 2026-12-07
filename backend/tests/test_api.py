from fastapi.testclient import TestClient
import pytest

from app.main import create_app

SEMESTRE = {
    "nome": "2026.2",
    "inicio": "2026-08-01",
    "fim": "2026-12-18",
    "status": "ativo",
}


def disciplina(semestre_id, **changes):
    return {
        "semestre_id": semestre_id,
        "nome": "Estruturas de Dados",
        "codigo": "COMP201",
        "professor": None,
        "carga_horaria": 60,
        "media_minima": 7,
        "limite_faltas_percentual": 25,
        **changes,
    }


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(tmp_path / "teste.sqlite3")) as client:
        yield client


def criar_semestre(client, **changes):
    response = client.post("/api/semestres", json={**SEMESTRE, **changes})
    assert response.status_code == 201
    return response.json()


def test_crud_semestre(client):
    assert client.get("/api/semestres").json() == []
    semestre = criar_semestre(client)
    path = f"/api/semestres/{semestre['id']}"

    assert client.get(path).json() == semestre
    updated = client.put(path, json={**SEMESTRE, "status": "encerrado"})
    assert updated.status_code == 200
    assert client.get("/api/semestres").json() == [updated.json()]
    assert updated.json()["status"] == "encerrado"
    response = client.delete(path)
    assert response.status_code == 204
    assert response.content == b""
    assert client.get(path).status_code == 404


def test_crud_disciplina_e_filtro_por_semestre(client):
    semestre = criar_semestre(client)
    outro = criar_semestre(client, nome="2027.1", inicio="2027-02-01", fim="2027-06-18")
    semestre_id = semestre["id"]
    outro_id = outro["id"]
    response = client.post("/api/disciplinas", json=disciplina(semestre_id))
    assert response.status_code == 201
    registro = response.json()
    path = f"/api/disciplinas/{registro['id']}"

    assert client.get(path).json() == registro
    assert client.get("/api/disciplinas").json() == [registro]
    assert client.get("/api/disciplinas", params={"semestre_id": semestre_id}).json() == [registro]
    assert client.get("/api/disciplinas", params={"semestre_id": outro_id}).json() == []

    updated = client.put(path, json=disciplina(outro_id, nome="Algoritmos"))
    assert updated.status_code == 200
    assert updated.json()["nome"] == "Algoritmos"
    assert client.get("/api/disciplinas", params={"semestre_id": outro_id}).json() == [updated.json()]
    assert client.delete(path).status_code == 204
    assert client.get(path).status_code == 404
    assert client.put(path, json=disciplina(semestre_id)).status_code == 404
    assert client.delete(path).status_code == 404


@pytest.mark.parametrize(
    "changes",
    [{"nome": "   "}, {"carga_horaria": 0}, {"media_minima": 10.1}, {"limite_faltas_percentual": -1}],
)
def test_disciplina_invalida_retorna_422(client, changes):
    semestre = criar_semestre(client)
    assert client.post("/api/disciplinas", json=disciplina(semestre["id"], **changes)).status_code == 422
    assert client.get("/api/disciplinas").json() == []


def test_semestre_com_datas_invertidas_retorna_422(client):
    response = client.post("/api/semestres", json={**SEMESTRE, "fim": "2026-07-31"})
    assert response.status_code == 422


def test_disciplina_exige_semestre_existente(client):
    response = client.post("/api/disciplinas", json=disciplina(999))
    assert response.status_code == 404
    assert client.get("/api/disciplinas").json() == []


def test_semestre_vinculado_so_pode_ser_apagado_depois_da_disciplina(client):
    semestre = criar_semestre(client)
    response = client.post("/api/disciplinas", json=disciplina(semestre["id"]))
    assert response.status_code == 201
    disciplina_id = response.json()["id"]
    path = f"/api/semestres/{semestre['id']}"

    assert client.delete(path).status_code == 409
    assert client.get(path).status_code == 200
    assert client.get(f"/api/disciplinas/{disciplina_id}").status_code == 200
    assert client.delete(f"/api/disciplinas/{disciplina_id}").status_code == 204
    assert client.delete(path).status_code == 204


def test_dados_sobrevivem_ao_reinicio(tmp_path):
    path = tmp_path / "persistencia.sqlite3"
    with TestClient(create_app(path)) as client:
        semestre = criar_semestre(client)
        response = client.post("/api/disciplinas", json=disciplina(semestre["id"]))
        assert response.status_code == 201
        registro = response.json()

    with TestClient(create_app(path)) as client:
        assert client.get(f"/api/semestres/{semestre['id']}").json() == semestre
        assert client.get(f"/api/disciplinas/{registro['id']}").json() == registro


def evento(**dados):
    return {
        "titulo": "Prova de Estruturas de Dados",
        "categoria": "prova",
        "inicio": "2026-12-07T14:00:00-03:00",
        "fim": "2026-12-07T16:00:00-03:00",
        **dados,
    }


def test_evento_vinculado_persiste_em_utc_e_pode_ser_editado_e_excluido(tmp_path):
    path = tmp_path / "agenda.sqlite3"
    with TestClient(create_app(path)) as client:
        semestre = criar_semestre(client)
        subject = client.post("/api/disciplinas", json=disciplina(semestre["id"])).json()
        response = client.post("/api/eventos", json=evento(disciplina_id=subject["id"]))
        assert response.status_code == 201
        saved = response.json()
        assert saved["inicio"] == "2026-12-07T17:00:00Z"
        assert saved["disciplina_id"] == subject["id"]

    with TestClient(create_app(path)) as client:
        url = f"/api/eventos/{saved['id']}"
        assert client.get(url).json() == saved
        changed = client.put(url, json=evento(titulo="Prova final", disciplina_id=subject["id"]))
        assert changed.status_code == 200
        assert changed.json()["titulo"] == "Prova final"
        assert client.delete(f"/api/disciplinas/{subject['id']}").status_code == 204
        assert client.get(url).json()["disciplina_id"] is None
        assert client.delete(url).status_code == 204
        assert client.get(url).status_code == 404


def test_lista_evento_que_cruza_periodo_e_exclui_limites_sem_sobreposicao(client):
    crosses = client.post("/api/eventos", json=evento(
        inicio="2026-12-06T23:30:00-03:00", fim="2026-12-07T00:30:00-03:00"
    )).json()
    afterwards = client.post("/api/eventos", json=evento(
        inicio="2026-12-07T00:30:00-03:00", fim="2026-12-07T01:00:00-03:00"
    ))
    assert afterwards.status_code == 201
    response = client.get("/api/eventos", params={
        "inicio": "2026-12-07T00:00:00-03:00", "fim": "2026-12-07T00:30:00-03:00"
    })
    assert response.status_code == 200
    assert response.json() == [crosses]


def test_conflito_precisa_de_confirmacao_e_reavalia_novos_eventos(client):
    first = client.post("/api/eventos", json=evento()).json()
    overlap = evento(titulo="Monitoria", categoria="monitoria", inicio="2026-12-07T15:00:00-03:00")
    blocked = client.post("/api/eventos", json=overlap)
    assert blocked.status_code == 409
    assert [item["id"] for item in blocked.json()["detail"]["conflitos"]] == [first["id"]]
    another = client.post(
        "/api/eventos", json={**overlap, "titulo": "Estudo", "conflitos_confirmados": [first["id"]]}
    )
    assert another.status_code == 201
    still_blocked = client.post("/api/eventos", json={**overlap, "conflitos_confirmados": [first["id"]]})
    assert still_blocked.status_code == 409
    confirmed = client.post("/api/eventos", json={
        **overlap, "conflitos_confirmados": [first["id"], another.json()["id"]],
    })
    assert confirmed.status_code == 201


@pytest.mark.parametrize("dados", [
    {"fim": "2026-12-07T14:00:00-03:00"},
    {"inicio": "2026-12-07T14:00:00"},
    {"categoria": "desconhecida"},
])
def test_evento_rejeita_entrada_invalida(client, dados):
    assert client.post("/api/eventos", json=evento(**dados)).status_code == 422


def test_evento_exige_disciplina_existente_apenas_quando_informada(client):
    assert client.post("/api/eventos", json=evento(disciplina_id=999)).status_code == 404
    assert client.post("/api/eventos", json=evento()).status_code == 201


def materia(client, **semestre):
    period = criar_semestre(client, **semestre)
    response = client.post("/api/disciplinas", json=disciplina(period["id"]))
    assert response.status_code == 201
    return response.json()["id"]


def horario(dia_semana=0, inicio="14:00", fim="16:00"):
    return {"dia_semana": dia_semana, "inicio": inicio, "fim": fim, "fuso": "America/Sao_Paulo"}


def periodo(inicio="2026-12-07T00:00:00-03:00", fim="2026-12-14T00:00:00-03:00"):
    return {"inicio": inicio, "fim": fim}


def avaliacao(disciplina_id, dia, **dados):
    return {
        **evento(inicio=f"2026-12-{dia:02d}T14:00:00-03:00", fim=f"2026-12-{dia:02d}T16:00:00-03:00"),
        "disciplina_id": disciplina_id, "nota_maxima": 10, "peso": 1, **dados,
    }


def test_aulas_se_repetem_apenas_no_semestre_e_nao_duplicam(client):
    id = materia(client, inicio="2026-12-07", fim="2026-12-18")
    path = f"/api/disciplinas/{id}/horarios"
    response = client.post(path, json=horario())
    assert response.status_code == 201
    item = response.json()
    assert client.put(f"/api/horarios/{item['id']}", json=horario()).status_code == 200
    assert client.post(path, json=horario()).status_code == 409
    assert client.get(path).json() == [item]
    agenda = client.get("/api/eventos", params=periodo("2026-11-30T00:00:00Z", "2026-12-22T00:00:00Z")).json()
    assert [(a["origem"], a["inicio"]) for a in agenda] == [
        ("horario", "2026-12-07T17:00:00Z"), ("horario", "2026-12-14T17:00:00Z"),
    ]
    assert client.put(f"/api/horarios/{item['id']}", json=horario(dia_semana=1)).status_code == 200
    assert client.get("/api/eventos", params=periodo()).json()[0]["inicio"] == "2026-12-08T17:00:00Z"
    assert client.delete(f"/api/horarios/{item['id']}").status_code == 204
    assert client.get("/api/eventos", params=periodo()).json() == []


def test_prova_e_evento_manual_identificam_aula_recorrente_como_conflito(client):
    id = materia(client)
    assert client.post(f"/api/disciplinas/{id}/horarios", json=horario()).status_code == 201
    candidate = avaliacao(id, 7)
    conflict = client.post("/api/avaliacoes", json=candidate)
    assert conflict.status_code == 409
    lesson = conflict.json()["detail"]["conflitos"][0]
    assert lesson["origem"] == "horario"
    saved = client.post("/api/avaliacoes", json={**candidate, "conflitos_confirmados": [lesson["chave"]]})
    assert saved.status_code == 201
    grade = client.put(f"/api/avaliacoes/{saved.json()['id']}", json={**candidate, "nota_obtida": 0})
    assert grade.status_code == 200
    assert grade.json()["nota_obtida"] == 0
    blocked = client.post("/api/eventos", json=evento())
    assert blocked.status_code == 409
    assert {item["origem"] for item in blocked.json()["detail"]["conflitos"]} == {"horario", "avaliacao"}
    assert len(client.get("/api/eventos", params=periodo()).json()) == 2


def test_horario_novo_tambem_detecta_evento_preexistente(client):
    id = materia(client)
    manual = client.post("/api/eventos", json=evento()).json()
    path = f"/api/disciplinas/{id}/horarios"
    response = client.post(path, json=horario())
    assert response.status_code == 409
    assert response.json()["detail"]["conflitos"] == [manual]
    assert client.post(path, json={**horario(), "conflitos_confirmados": [manual["id"]]}).status_code == 201


def test_media_ponderada_e_nota_necessaria_respeitam_escala_e_zero(client):
    id = materia(client)
    path = "/api/avaliacoes"
    for dia, values in ((8, {"nota_obtida": 14, "nota_maxima": 20}), (9, {"nota_obtida": 5.5}), (10, {})):
        response = client.post(path, json=avaliacao(id, dia, **values))
        assert response.status_code == 201
    data = client.get(path, params={"disciplina_id": id}).json()
    assert data["resumo"]["media_atual"] == 6.25
    assert data["resumo"]["nota_necessaria"]["valor"] == 8.5
    remaining = data["avaliacoes"][-1]
    changed = client.put(f"{path}/{remaining['id']}", json=avaliacao(id, 10, nota_obtida=0, peso=2))
    assert changed.status_code == 200
    result = client.get(path, params={"disciplina_id": id}).json()["resumo"]
    assert result["media_atual"] == 3.13
    assert result["situacao"] == "abaixo_da_meta"
    assert client.post(path, json=avaliacao(id, 11, nota_obtida=11)).status_code == 422


def test_visao_geral_mostra_apenas_indicadores_calculados(client):
    id = materia(client)
    assert client.post(f"/api/disciplinas/{id}/horarios", json=horario()).status_code == 201
    assert client.post("/api/avaliacoes", json=avaliacao(id, 8, nota_obtida=0, peso=2)).status_code == 201
    assert client.post("/api/avaliacoes", json=avaliacao(id, 9)).status_code == 201
    response = client.get("/api/visao-geral", params={**periodo(), "agora": "2026-12-07T08:00:00-03:00"})
    assert response.status_code == 200
    data = response.json()
    assert data["disciplinas_ativas"] == 1
    assert data["aulas_na_semana"] == 1
    assert data["total_provas"] == 2
    assert data["media_geral"] == 0
    assert data["alertas"][0]["situacao"] == "inalcancavel"
    assert len(data["semana"]) == 3
