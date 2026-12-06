-- 296 · Banco de fotos diário (Ricardo 06/12/2026): fotos novas do Ricardo e das mentoras Íris e Ivy
-- geradas todos os dias no Gemini pelo swarm do Mac (tipo gerar_foto_gemini) e usadas pelos motores
-- de conteúdo (carrossel diário e reels do @ricardogarciapt) para não repetirem sempre as mesmas.

create table if not exists public.fotos_banco (
  id uuid primary key default gen_random_uuid(),
  persona text not null check (persona in ('ricardo', 'iris', 'ivy')),
  url text not null unique,
  cena text,
  prompt text,
  origem text not null default 'gemini-swarm',
  ativa boolean not null default true,   -- false = rejeitada; os motores deixam de a usar
  usos integer not null default 0,
  criado_em timestamptz not null default now()
);
create index if not exists fotos_banco_persona_idx on public.fotos_banco (persona, ativa, criado_em desc);
alter table public.fotos_banco enable row level security; -- só service role

insert into storage.buckets (id, name, public)
values ('fotos-banco', 'fotos-banco', true)
on conflict (id) do nothing;

-- Cenas a rodar (a mais antiga ou nunca usada primeiro). Ficam de fora as que já existem:
-- Ricardo (cowork, mercado, mercearia, livraria, café de 03/12) e as cenas_sugeridas das mentoras.
create table if not exists public.fotos_banco_cenas (
  id serial primary key,
  persona text not null check (persona in ('ricardo', 'iris', 'ivy')),
  cena text not null,
  usada_em timestamptz,
  unique (persona, cena)
);
alter table public.fotos_banco_cenas enable row level security;

insert into public.fotos_banco_cenas (persona, cena) values
  ('ricardo', 'walking along the Tagus riverside in Lisbon at golden hour, light jacket, city and bridge behind him'),
  ('ricardo', 'sitting on a tram 28 in Lisbon looking out the window, casual shirt'),
  ('ricardo', 'at a miradouro viewpoint over Lisbon rooftops, leaning on the railing, smiling'),
  ('ricardo', 'working on a laptop at a hotel lobby table, smart casual outfit, warm lamps'),
  ('ricardo', 'presenting to a small group around a meeting table in a bright office, gesturing with one hand'),
  ('ricardo', 'jogging in a park in the early morning, sports clothes'),
  ('ricardo', 'standing at an airport gate with a backpack, checking his phone, planes through the window'),
  ('ricardo', 'cooking in a modern kitchen at home, sleeves rolled up'),
  ('ricardo', 'having lunch on a restaurant terrace by the sea, relaxed'),
  ('ricardo', 'writing on a whiteboard full of diagrams in a small studio office'),
  ('ricardo', 'recording a podcast at a desk with a microphone and headphones, studio lights behind'),
  ('ricardo', 'walking through a train station with a coffee in hand, overcoat'),
  ('ricardo', 'reading on a sofa by a large window on a rainy day, sweater'),
  ('ricardo', 'at the gym lifting dumbbells, focused'),
  ('ricardo', 'on a boat deck on the Tagus with the city behind, sunglasses on his head'),
  ('ricardo', 'talking with two friends at a rooftop bar at sunset, laughing'),
  ('ricardo', 'sitting on stone steps in Alfama with his phone, cobbled street around'),
  ('ricardo', 'driving a car, seen from the passenger seat, city outside'),
  ('ricardo', 'at a beach in Cascais walking by the water, linen shirt'),
  ('ricardo', 'standing in front of a big screen with charts at a conference, wide shot of the room'),
  ('iris', 'at a farmers market in Lisbon filming produce b-roll with her phone, olive jacket'),
  ('iris', 'sitting on the floor of a sunny living room surrounded by printed storyboards'),
  ('iris', 'in a bookshop holding a book up to the phone camera'),
  ('iris', 'at a pottery workshop filming her hands on the wheel'),
  ('iris', 'on a tram in Lisbon recording a selfie video, soft light'),
  ('iris', 'in a park under trees with a gimbal, cream sweater'),
  ('iris', 'at a bakery counter recording a product review with a croissant'),
  ('iris', 'packing a camera bag on a wooden table before a shoot'),
  ('iris', 'at the beach in the evening recording a voice note, rust-coloured scarf'),
  ('iris', 'in a minimalist studio arranging a flat-lay of products for a photo'),
  ('iris', 'on a rooftop at sunset checking footage on her phone'),
  ('iris', 'in a coworking booth editing on a laptop with headphones'),
  ('ivy', 'in a London-style café window seat typing captions on a laptop'),
  ('ivy', 'on a city bridge at dusk filming a walking vlog'),
  ('ivy', 'in a bright kitchen filming a recipe tutorial with a phone on a tripod'),
  ('ivy', 'at a flower market holding a bouquet up to the camera'),
  ('ivy', 'in a gym recording a short fitness tip, sporty outfit'),
  ('ivy', 'on a bed with a laptop, planning a content calendar, cosy jumper'),
  ('ivy', 'at a museum hall taking a photo of a painting with her phone'),
  ('ivy', 'in a car parked, recording a talking-head video on the dashboard mount'),
  ('ivy', 'at a rooftop terrace with a ring light, laughing'),
  ('ivy', 'in a vintage clothing shop filming a try-on'),
  ('ivy', 'walking in the rain with an umbrella, holding the phone to record'),
  ('ivy', 'at a desk with two monitors editing a reel timeline')
on conflict (persona, cena) do nothing;

-- Mete as tarefas do dia na fila do swarm: 3 do Ricardo + 2 de cada mentora = 7 (o Gemini grátis dá ~8/dia).
-- Não empilha: se ainda houver tarefas destas por fazer (worker parado), não acrescenta mais.
create or replace function public.fotos_banco_enfileirar()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pendentes integer;
  v_total integer := 0;
  v_cena record;
  v_prompt text;
  v_refs jsonb;
  v_quota record;
begin
  select count(*) into v_pendentes
  from browser_tarefas
  where tipo = 'gerar_foto_gemini' and estado in ('pendente', 'a_correr', 'aguarda_dono');
  if v_pendentes > 0 then
    return 0;
  end if;

  for v_quota in select * from (values ('ricardo', 3), ('iris', 2), ('ivy', 2)) as q(persona, n) loop
    for v_cena in
      select id, cena from fotos_banco_cenas
      where persona = v_quota.persona
      order by usada_em asc nulls first, id
      limit v_quota.n
    loop
      if v_quota.persona = 'ricardo' then
        v_prompt := 'The attached photos show the same real man. Create a new photorealistic candid photo of exactly this man '
          || '(same face, same short dark hair with faded sides, same light stubble, same skin tone and build). '
          || 'Medium or wide shot, not a close-up portrait: ' || v_cena.cena
          || '. Natural light, 35mm documentary style, authentic, no text, no logos, no watermark.';
        v_refs := '["public/capas/ref/rg-tablet.jpg","public/capas/ref/rg-blazer.jpg","public/social/ricardogarcia/fotos-2026-12-03/ricardo-coworking-lisboa.jpg"]'::jsonb;
      elsif v_quota.persona = 'iris' then
        v_prompt := 'Photo of the same woman as the reference image (identical face: soft oval face, light green almond eyes, freckles, '
          || 'copper-ginger long wavy hair, small gold hoops). Same woman, identical face and hair. New scene: ' || v_cena.cena
          || '. Earth-tone outfit. Smartphone-realistic, natural light, authentic UGC creator vibe, no text, no logos.';
        v_refs := '["public/social/iris/perfil.jpg"]'::jsonb;
      else
        v_prompt := 'Photo of the same woman as the reference image (identical face: heart-oval face, hazel-green eyes, freckles, '
          || 'bright copper-red long wavy hair, middle part, gold hoops). Same woman, identical face and hair. New scene: ' || v_cena.cena
          || '. Front-camera realism, daylight, authentic creator vibe, no text, no logos.';
        v_refs := '["public/social/ivy/perfil.jpg"]'::jsonb;
      end if;

      insert into browser_tarefas (titulo, tipo, params, prioridade)
      values (
        'Foto diária · ' || v_quota.persona,
        'gerar_foto_gemini',
        jsonb_build_object('persona', v_quota.persona, 'cena', v_cena.cena, 'prompt', v_prompt, 'referencias', v_refs),
        6
      );
      update fotos_banco_cenas set usada_em = now() where id = v_cena.id;
      v_total := v_total + 1;
    end loop;
  end loop;
  return v_total;
end;
$$;

-- Todos os dias às 07:00 UTC.
select cron.schedule('fotos-banco-diario', '0 7 * * *', 'select public.fotos_banco_enfileirar()');
