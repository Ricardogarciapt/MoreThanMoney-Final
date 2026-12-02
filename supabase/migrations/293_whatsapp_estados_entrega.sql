-- Estados de entrega do WhatsApp Cloud API (sent, delivered, read, failed), recebidos pelo webhook.
-- Sem isto não há taxa de bloqueios: o webhook ignorava os `statuses`.
create table if not exists whatsapp_estados_entrega (
  id bigint generated always as identity primary key,
  mensagem_id text not null,
  destino text,
  estado text not null,
  codigo_erro text,
  ocorrido_em timestamptz not null default now(),
  unique (mensagem_id, estado)
);

create index if not exists whatsapp_estados_entrega_ocorrido_idx
  on whatsapp_estados_entrega (ocorrido_em desc);

alter table whatsapp_estados_entrega enable row level security;
