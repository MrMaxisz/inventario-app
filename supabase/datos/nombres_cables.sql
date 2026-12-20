-- Nombres más claros para los conductores: «Alambre» no se entiende como cable eléctrico.
-- Se agrega «sólido» para distinguirlos del cable trenzado del mismo calibre y color.
-- No toca «alambre de amarre», «alambre razor» ni el alambre de acero para amarrar: esos sí son alambre.
-- Se puede correr varias veces.
begin;
update public.materiales
   set descripcion = regexp_replace(descripcion, '^Alambre (THHN \d+ AWG)', 'Cable \1 sólido')
 where descripcion ~ '^Alambre THHN \d+ AWG';
update public.materiales
   set descripcion = regexp_replace(descripcion, '^Alambre TNM', 'Cable TNM')
 where descripcion ~ '^Alambre TNM ';
update public.materiales
   set descripcion = 'Estaño para soldar en tubo 60/40, 0.8 mm'
 where descripcion = 'Alambre estano en tubo 60/40 pen 0.8 mm';
commit;
