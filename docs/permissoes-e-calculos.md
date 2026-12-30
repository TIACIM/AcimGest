# Permissões e regras de acompanhamento

## Papéis

| Perfil | Acesso previsto na primeira versão |
| --- | --- |
| Administrador/TI | Usuários, departamentos, ciclos, auditoria e todos os registros |
| Gestão de Pessoas | Consulta geral e construção de processos; apoio a registros de pessoas |
| Gestora | Registros dos departamentos associados, reuniões, processos e feedback individual do departamento |
| Colaborador | Registros do departamento associado e atualização das atividades próprias |
| Superintendência | Consulta consolidada e relatórios |
| Presidência | Consulta consolidada e relatórios |

O servidor valida o papel e o vínculo do departamento antes de gravar ou exibir registros. Feedback S-C-I não aparece no resumo executivo. Este documento descreve a autorização implementada; a ACIM deve validar a matriz final antes da implantação.

## Cálculos

- O painel conta registros. Não transforma a contagem em percentual de atingimento.
- O mapa semanal seleciona atividades com início ou prazo na semana ISO atual.
- Valores de indicador são apresentados como armazenados, com unidade e período; não há média entre indicadores nem fórmula presumida.
- Objetivos ativos acima do limite orientativo de três são recusados ao registrar um novo objetivo. O histórico fica preservado.
- Os 2–4 indicadores são uma orientação informativa. Cadastros fora da faixa não são removidos nem bloqueados.
- A ausência de valor é apresentada como “sem informação”; nunca vira zero.

## Auditoria

Cadastros e alterações relevantes registram usuário, ação, tipo de entidade e data em `audit_log`. Defina retenção e acesso a essa trilha com a administração.
