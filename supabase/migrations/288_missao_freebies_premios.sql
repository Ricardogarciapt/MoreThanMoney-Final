-- Freebies da Missão na secção Prémios: os e-books grátis da casa, a pedir com moedas (o Ricardo aprova).
-- Custo baixo e sem requisitos de antiguidade: quem começa já tem algo para pedir ao fim de poucos dias.
insert into rg_app_recompensas (titulo, descricao, custo, min_dias_conta, min_dias_ativos, min_patente, cooldown_dias, stock_mes, ordem, activo, produto_slug)
select * from (values
  ('Guia · O Primeiro Passo', 'Por onde começar sem te perderes: o guia de entrada da casa (PDF + versão interativa). Grátis.', 5, 0, 0, 0, 365, null, 1, true, 'o-primeiro-passo'),
  ('Guia · O Plano de 3 Passos', 'Um plano simples em três passos para organizar a semana. Grátis.', 5, 0, 0, 0, 365, null, 2, true, 'o-plano-de-3-passos'),
  ('Guia · Scanners MTM', 'Como ler os scanners MTM sem te deixares levar pela emoção. Grátis.', 10, 3, 3, 1, 365, null, 3, true, 'guia-dos-scanners'),
  ('E-book · A Decisão Que Adias', 'Para quem sabe o que mudar e ainda não avança. Grátis em troca de contacto.', 15, 7, 5, 1, 365, null, 4, true, 'a-decisao-que-adias'),
  ('E-book · O Método Frio', 'O método para decidir sem pressa e sem ruído. Grátis em troca de contacto.', 20, 7, 5, 1, 365, null, 5, true, 'o-metodo-frio')
) v(titulo, descricao, custo, min_dias_conta, min_dias_ativos, min_patente, cooldown_dias, stock_mes, ordem, activo, produto_slug)
where not exists (select 1 from rg_app_recompensas r where r.produto_slug = v.produto_slug);
