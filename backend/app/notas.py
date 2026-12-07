from decimal import Decimal, ROUND_CEILING, ROUND_HALF_UP


def decimal(valor):
    return Decimal(str(valor))


def arredondar(valor, modo=ROUND_HALF_UP):
    return float(valor.quantize(Decimal("0.01"), rounding=modo))


def resumir_notas(disciplina, avaliacoes):
    nota_meta = decimal(disciplina.media_minima)
    peso_avaliado = Decimal(0)
    pontos = Decimal(0)
    pendentes = []

    for avaliacao in avaliacoes:
        peso = decimal(avaliacao.peso)
        if avaliacao.nota_obtida is None:
            pendentes.append(avaliacao)
        else:
            peso_avaliado += peso
            pontos += decimal(avaliacao.nota_obtida) / decimal(avaliacao.nota_maxima) * 10 * peso

    peso_pendente = sum((decimal(item.peso) for item in pendentes), Decimal(0))
    media = pontos / peso_avaliado if peso_avaliado else None
    pontos_necessarios = nota_meta * (peso_avaliado + peso_pendente) - pontos
    resumo = {
        "media_atual": arredondar(media) if media is not None else None,
        "media_minima": disciplina.media_minima,
        "media_necessaria": None,
        "nota_necessaria": None,
        "pendentes": len(pendentes),
        "avaliadas": len(avaliacoes) - len(pendentes),
    }
    if not avaliacoes:
        return {**resumo, "situacao": "sem_avaliacoes"}
    if not pendentes:
        return {**resumo, "situacao": "meta_atingida" if pontos_necessarios <= 0 else "abaixo_da_meta"}
    if pontos_necessarios > 10 * peso_pendente:
        return {**resumo, "situacao": "inalcancavel"}

    media_necessaria = max(Decimal(0), pontos_necessarios / peso_pendente)
    resumo["media_necessaria"] = arredondar(media_necessaria, ROUND_CEILING)
    if len(pendentes) == 1:
        item = pendentes[0]
        resumo["nota_necessaria"] = {
            "titulo": item.titulo,
            "valor": arredondar(media_necessaria / 10 * decimal(item.nota_maxima), ROUND_CEILING),
            "maxima": item.nota_maxima,
        }
    return {**resumo, "situacao": "meta_garantida" if not media_necessaria else "em_andamento"}
