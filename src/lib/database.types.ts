
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "bitacora": {
                  Row: {
                    "accion": string,"antes": Json | null,"despues": Json | null,"dispositivo": string | null,"id": number,"motivo": string | null,"ocurrido_en": string,"proyecto_id": string | null,"registro_id": string | null,"tabla": string,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accion": string,"antes"?: Json | null,"despues"?: Json | null,"dispositivo"?: string | null,"id"?: never,"motivo"?: string | null,"ocurrido_en"?: string,"proyecto_id"?: string | null,"registro_id"?: string | null,"tabla": string,"usuario_id"?: string | null
                  }
                  Update: {
                    "accion"?: string,"antes"?: Json | null,"despues"?: Json | null,"dispositivo"?: string | null,"id"?: never,"motivo"?: string | null,"ocurrido_en"?: string,"proyecto_id"?: string | null,"registro_id"?: string | null,"tabla"?: string,"usuario_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"compra_urgente_lineas": {
                  Row: {
                    "cantidad": number,"compra_id": string,"costo_unitario": number,"factor": number,"id": string,"material_id": string,"proyecto_id": string,"unidad": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cantidad": number,"compra_id": string,"costo_unitario": number,"factor": number,"id"?: string,"material_id": string,"proyecto_id": string,"unidad": string
                  }
                  Update: {
                    "cantidad"?: number,"compra_id"?: string,"costo_unitario"?: number,"factor"?: number,"id"?: string,"material_id"?: string,"proyecto_id"?: string,"unidad"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "compra_urgente_lineas_compra_id_fkey"
      columns: ["compra_id"]
isOneToOne: false
      referencedRelation: "compras_urgentes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compra_urgente_lineas_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compra_urgente_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compra_urgente_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "compra_urgente_lineas_unidad_fkey"
      columns: ["unidad"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    }
                  ]
                },"compras_urgentes": {
                  Row: {
                    "comprado_por": string,"comprobante_ruta": string,"decidido_en": string | null,"decidido_por": string | null,"documento_numero": string | null,"documento_tipo": Database["public"]['Enums']["tipo_documento"],"estado": Database["public"]['Enums']["estado_compra_urgente"],"fecha_compra": string,"id": string,"motivo": string,"nota_decision": string | null,"numero": number,"partida_id": string | null,"proveedor_id": string | null,"proveedor_texto": string | null,"proyecto_id": string,"registrado_en": string,"total_usd": number
                  }
                  ComputedFields: never
                  Insert: {
                    "comprado_por": string,"comprobante_ruta": string,"decidido_en"?: string | null,"decidido_por"?: string | null,"documento_numero"?: string | null,"documento_tipo"?: Database["public"]['Enums']["tipo_documento"],"estado"?: Database["public"]['Enums']["estado_compra_urgente"],"fecha_compra"?: string,"id"?: string,"motivo": string,"nota_decision"?: string | null,"numero"?: never,"partida_id"?: string | null,"proveedor_id"?: string | null,"proveedor_texto"?: string | null,"proyecto_id": string,"registrado_en"?: string,"total_usd": number
                  }
                  Update: {
                    "comprado_por"?: string,"comprobante_ruta"?: string,"decidido_en"?: string | null,"decidido_por"?: string | null,"documento_numero"?: string | null,"documento_tipo"?: Database["public"]['Enums']["tipo_documento"],"estado"?: Database["public"]['Enums']["estado_compra_urgente"],"fecha_compra"?: string,"id"?: string,"motivo"?: string,"nota_decision"?: string | null,"numero"?: never,"partida_id"?: string | null,"proveedor_id"?: string | null,"proveedor_texto"?: string | null,"proyecto_id"?: string,"registrado_en"?: string,"total_usd"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "compras_urgentes_comprado_por_fkey"
      columns: ["comprado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_urgentes_decidido_por_fkey"
      columns: ["decidido_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_urgentes_partida_id_fkey"
      columns: ["partida_id"]
isOneToOne: false
      referencedRelation: "partidas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_urgentes_proveedor_id_fkey"
      columns: ["proveedor_id"]
isOneToOne: false
      referencedRelation: "proveedores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_urgentes_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_urgentes_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"conteo_lineas": {
                  Row: {
                    "agregado": boolean,"contado": number | null,"contado_en": string | null,"contado_por": string | null,"conteo_id": string,"diferencia": number | null,"esperado_al_contar": number | null,"esperado_inicio": number,"id": string,"material_id": string,"nota": string | null,"proyecto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agregado"?: boolean,"contado"?: number | null,"contado_en"?: string | null,"contado_por"?: string | null,"conteo_id": string,"diferencia"?: never,"esperado_al_contar"?: number | null,"esperado_inicio": number,"id"?: string,"material_id": string,"nota"?: string | null,"proyecto_id": string
                  }
                  Update: {
                    "agregado"?: boolean,"contado"?: number | null,"contado_en"?: string | null,"contado_por"?: string | null,"conteo_id"?: string,"diferencia"?: never,"esperado_al_contar"?: number | null,"esperado_inicio"?: number,"id"?: string,"material_id"?: string,"nota"?: string | null,"proyecto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conteo_lineas_contado_por_fkey"
      columns: ["contado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conteo_lineas_conteo_id_fkey"
      columns: ["conteo_id"]
isOneToOne: false
      referencedRelation: "conteos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conteo_lineas_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conteo_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conteo_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"conteos": {
                  Row: {
                    "aplicado_en": string | null,"aplicado_por": string | null,"cancelado_en": string | null,"cancelado_por": string | null,"categorias": (string)[] | null,"estado": Database["public"]['Enums']["estado_conteo"],"id": string,"iniciado_en": string,"iniciado_por": string,"motivo": string | null,"motivo_cancelacion": string | null,"movimiento_id": string | null,"notas": string | null,"numero": number,"proyecto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aplicado_en"?: string | null,"aplicado_por"?: string | null,"cancelado_en"?: string | null,"cancelado_por"?: string | null,"categorias"?: (string)[] | null,"estado"?: Database["public"]['Enums']["estado_conteo"],"id"?: string,"iniciado_en"?: string,"iniciado_por"?: string,"motivo"?: string | null,"motivo_cancelacion"?: string | null,"movimiento_id"?: string | null,"notas"?: string | null,"numero"?: never,"proyecto_id": string
                  }
                  Update: {
                    "aplicado_en"?: string | null,"aplicado_por"?: string | null,"cancelado_en"?: string | null,"cancelado_por"?: string | null,"categorias"?: (string)[] | null,"estado"?: Database["public"]['Enums']["estado_conteo"],"id"?: string,"iniciado_en"?: string,"iniciado_por"?: string,"motivo"?: string | null,"motivo_cancelacion"?: string | null,"movimiento_id"?: string | null,"notas"?: string | null,"numero"?: never,"proyecto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conteos_aplicado_por_fkey"
      columns: ["aplicado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conteos_cancelado_por_fkey"
      columns: ["cancelado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conteos_iniciado_por_fkey"
      columns: ["iniciado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conteos_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: true
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conteos_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "conteos_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "conteos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conteos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"cotizacion_lineas": {
                  Row: {
                    "cotizacion_id": string,"linea_id": string,"notas": string | null,"precio_unitario": number,"proyecto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cotizacion_id": string,"linea_id": string,"notas"?: string | null,"precio_unitario": number,"proyecto_id": string
                  }
                  Update: {
                    "cotizacion_id"?: string,"linea_id"?: string,"notas"?: string | null,"precio_unitario"?: number,"proyecto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cotizacion_lineas_cotizacion_id_fkey"
      columns: ["cotizacion_id"]
isOneToOne: false
      referencedRelation: "cotizaciones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cotizacion_lineas_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: false
      referencedRelation: "requisicion_lineas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cotizacion_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cotizacion_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"cotizaciones": {
                  Row: {
                    "costo_transporte_usd": number,"creado_en": string,"creado_por": string,"credito_dias": number,"elegida": boolean,"elegida_en": string | null,"elegida_por": string | null,"entrega_dias": number,"fecha": string,"id": string,"motivo_eleccion": string | null,"notas": string | null,"proveedor_id": string,"proyecto_id": string,"referencia": string | null,"requisicion_id": string,"transporte": string,"valida_hasta": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "costo_transporte_usd"?: number,"creado_en"?: string,"creado_por"?: string,"credito_dias"?: number,"elegida"?: boolean,"elegida_en"?: string | null,"elegida_por"?: string | null,"entrega_dias"?: number,"fecha"?: string,"id"?: string,"motivo_eleccion"?: string | null,"notas"?: string | null,"proveedor_id": string,"proyecto_id": string,"referencia"?: string | null,"requisicion_id": string,"transporte": string,"valida_hasta"?: string | null
                  }
                  Update: {
                    "costo_transporte_usd"?: number,"creado_en"?: string,"creado_por"?: string,"credito_dias"?: number,"elegida"?: boolean,"elegida_en"?: string | null,"elegida_por"?: string | null,"entrega_dias"?: number,"fecha"?: string,"id"?: string,"motivo_eleccion"?: string | null,"notas"?: string | null,"proveedor_id"?: string,"proyecto_id"?: string,"referencia"?: string | null,"requisicion_id"?: string,"transporte"?: string,"valida_hasta"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cotizaciones_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cotizaciones_elegida_por_fkey"
      columns: ["elegida_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cotizaciones_proveedor_id_fkey"
      columns: ["proveedor_id"]
isOneToOne: false
      referencedRelation: "proveedores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cotizaciones_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cotizaciones_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "cotizaciones_requisicion_id_fkey"
      columns: ["requisicion_id"]
isOneToOne: false
      referencedRelation: "requisiciones"
      referencedColumns: ["id"]
    }
                  ]
                },"devoluciones": {
                  Row: {
                    "condicion": Database["public"]['Enums']["condicion_herramienta"],"devuelto_en": string,"id": string,"notas": string | null,"prestamo_id": string,"proyecto_id": string,"recibido_por": string
                  }
                  ComputedFields: never
                  Insert: {
                    "condicion": Database["public"]['Enums']["condicion_herramienta"],"devuelto_en"?: string,"id"?: string,"notas"?: string | null,"prestamo_id": string,"proyecto_id": string,"recibido_por": string
                  }
                  Update: {
                    "condicion"?: Database["public"]['Enums']["condicion_herramienta"],"devuelto_en"?: string,"id"?: string,"notas"?: string | null,"prestamo_id"?: string,"proyecto_id"?: string,"recibido_por"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "devoluciones_prestamo_id_fkey"
      columns: ["prestamo_id"]
isOneToOne: true
      referencedRelation: "prestamos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devoluciones_prestamo_id_fkey"
      columns: ["prestamo_id"]
isOneToOne: true
      referencedRelation: "v_herramientas"
      referencedColumns: ["prestamo_id"]
    },{
      foreignKeyName: "devoluciones_prestamo_id_fkey"
      columns: ["prestamo_id"]
isOneToOne: true
      referencedRelation: "v_prestamos"
      referencedColumns: ["prestamo_id"]
    },{
      foreignKeyName: "devoluciones_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devoluciones_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "devoluciones_recibido_por_fkey"
      columns: ["recibido_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"documentos_proyecto": {
                  Row: {
                    "archivo_nombre": string,"eliminado_en": string | null,"eliminado_por": string | null,"frente_id": string | null,"id": string,"mime": string,"motivo_eliminacion": string | null,"nombre": string,"notas": string | null,"periodo": string | null,"proyecto_id": string,"ruta": string,"subido_en": string,"subido_por": string,"tamano_bytes": number,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archivo_nombre": string,"eliminado_en"?: string | null,"eliminado_por"?: string | null,"frente_id"?: string | null,"id"?: string,"mime": string,"motivo_eliminacion"?: string | null,"nombre": string,"notas"?: string | null,"periodo"?: string | null,"proyecto_id": string,"ruta": string,"subido_en"?: string,"subido_por"?: string,"tamano_bytes": number,"tipo": string
                  }
                  Update: {
                    "archivo_nombre"?: string,"eliminado_en"?: string | null,"eliminado_por"?: string | null,"frente_id"?: string | null,"id"?: string,"mime"?: string,"motivo_eliminacion"?: string | null,"nombre"?: string,"notas"?: string | null,"periodo"?: string | null,"proyecto_id"?: string,"ruta"?: string,"subido_en"?: string,"subido_por"?: string,"tamano_bytes"?: number,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "documentos_proyecto_eliminado_por_fkey"
      columns: ["eliminado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documentos_proyecto_frente_id_fkey"
      columns: ["frente_id"]
isOneToOne: false
      referencedRelation: "frentes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documentos_proyecto_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documentos_proyecto_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "documentos_proyecto_subido_por_fkey"
      columns: ["subido_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"entrada_diferencias": {
                  Row: {
                    "cantidad_pedida_base": number,"cantidad_recibida_base": number,"creado_en": string,"creado_por": string,"descripcion_hoja": string | null,"id": string,"material_id": string,"movimiento_id": string,"nota": string | null,"proyecto_id": string,"requisicion_linea_id": string | null,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cantidad_pedida_base": number,"cantidad_recibida_base": number,"creado_en"?: string,"creado_por"?: string,"descripcion_hoja"?: string | null,"id"?: string,"material_id": string,"movimiento_id": string,"nota"?: string | null,"proyecto_id": string,"requisicion_linea_id"?: string | null,"tipo": string
                  }
                  Update: {
                    "cantidad_pedida_base"?: number,"cantidad_recibida_base"?: number,"creado_en"?: string,"creado_por"?: string,"descripcion_hoja"?: string | null,"id"?: string,"material_id"?: string,"movimiento_id"?: string,"nota"?: string | null,"proyecto_id"?: string,"requisicion_linea_id"?: string | null,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "entrada_diferencias_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entrada_diferencias_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entrada_diferencias_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: false
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entrada_diferencias_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: false
      referencedRelation: "v_kardex"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "entrada_diferencias_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: false
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "entrada_diferencias_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entrada_diferencias_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "entrada_diferencias_requisicion_linea_id_fkey"
      columns: ["requisicion_linea_id"]
isOneToOne: false
      referencedRelation: "requisicion_lineas"
      referencedColumns: ["id"]
    }
                  ]
                },"frente_montos": {
                  Row: {
                    "actualizado_en": string,"actualizado_por": string | null,"frente_id": string,"materiales_usd": number,"proyecto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"actualizado_por"?: string | null,"frente_id": string,"materiales_usd"?: number,"proyecto_id": string
                  }
                  Update: {
                    "actualizado_en"?: string,"actualizado_por"?: string | null,"frente_id"?: string,"materiales_usd"?: number,"proyecto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "frente_montos_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "frente_montos_frente_id_fkey"
      columns: ["frente_id"]
isOneToOne: true
      referencedRelation: "frentes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "frente_montos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "frente_montos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"frentes": {
                  Row: {
                    "activo": boolean,"creado_en": string,"creado_por": string | null,"id": string,"nombre": string,"orden": number,"proyecto_id": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"nombre": string,"orden"?: number,"proyecto_id": string,"tipo"?: string
                  }
                  Update: {
                    "activo"?: boolean,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"nombre"?: string,"orden"?: number,"proyecto_id"?: string,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "frentes_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "frentes_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "frentes_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"herramienta_cambios": {
                  Row: {
                    "a_estado": Database["public"]['Enums']["estado_herramienta"],"a_proyecto_id": string | null,"de_estado": Database["public"]['Enums']["estado_herramienta"],"de_proyecto_id": string | null,"herramienta_id": string,"id": string,"motivo": string,"registrado_en": string,"registrado_por": string
                  }
                  ComputedFields: never
                  Insert: {
                    "a_estado": Database["public"]['Enums']["estado_herramienta"],"a_proyecto_id"?: string | null,"de_estado": Database["public"]['Enums']["estado_herramienta"],"de_proyecto_id"?: string | null,"herramienta_id": string,"id"?: string,"motivo": string,"registrado_en"?: string,"registrado_por": string
                  }
                  Update: {
                    "a_estado"?: Database["public"]['Enums']["estado_herramienta"],"a_proyecto_id"?: string | null,"de_estado"?: Database["public"]['Enums']["estado_herramienta"],"de_proyecto_id"?: string | null,"herramienta_id"?: string,"id"?: string,"motivo"?: string,"registrado_en"?: string,"registrado_por"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "herramienta_cambios_a_proyecto_id_fkey"
      columns: ["a_proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "herramienta_cambios_a_proyecto_id_fkey"
      columns: ["a_proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "herramienta_cambios_de_proyecto_id_fkey"
      columns: ["de_proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "herramienta_cambios_de_proyecto_id_fkey"
      columns: ["de_proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "herramienta_cambios_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "herramienta_cambios_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "v_herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "herramienta_cambios_registrado_por_fkey"
      columns: ["registrado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"herramientas": {
                  Row: {
                    "codigo": string,"creado_en": string,"creado_por": string | null,"estado": Database["public"]['Enums']["estado_herramienta"],"foto_ruta": string | null,"id": string,"marca": string | null,"modelo": string | null,"nombre": string,"notas": string | null,"proyecto_id": string | null,"serie": string | null,"valor_referencia": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "codigo": string,"creado_en"?: string,"creado_por"?: string | null,"estado"?: Database["public"]['Enums']["estado_herramienta"],"foto_ruta"?: string | null,"id"?: string,"marca"?: string | null,"modelo"?: string | null,"nombre": string,"notas"?: string | null,"proyecto_id"?: string | null,"serie"?: string | null,"valor_referencia"?: number | null
                  }
                  Update: {
                    "codigo"?: string,"creado_en"?: string,"creado_por"?: string | null,"estado"?: Database["public"]['Enums']["estado_herramienta"],"foto_ruta"?: string | null,"id"?: string,"marca"?: string | null,"modelo"?: string | null,"nombre"?: string,"notas"?: string | null,"proyecto_id"?: string | null,"serie"?: string | null,"valor_referencia"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "herramientas_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "herramientas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "herramientas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"imprevistos": {
                  Row: {
                    "cerrado_en": string | null,"cerrado_por": string | null,"descripcion": string,"estado": string,"fecha": string,"frente_id": string | null,"id": string,"monto_estimado_usd": number,"nota_cierre": string | null,"partida_id": string | null,"proyecto_id": string,"registrado_en": string,"registrado_por": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cerrado_en"?: string | null,"cerrado_por"?: string | null,"descripcion": string,"estado"?: string,"fecha"?: string,"frente_id"?: string | null,"id"?: string,"monto_estimado_usd": number,"nota_cierre"?: string | null,"partida_id"?: string | null,"proyecto_id": string,"registrado_en"?: string,"registrado_por"?: string
                  }
                  Update: {
                    "cerrado_en"?: string | null,"cerrado_por"?: string | null,"descripcion"?: string,"estado"?: string,"fecha"?: string,"frente_id"?: string | null,"id"?: string,"monto_estimado_usd"?: number,"nota_cierre"?: string | null,"partida_id"?: string | null,"proyecto_id"?: string,"registrado_en"?: string,"registrado_por"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "imprevistos_cerrado_por_fkey"
      columns: ["cerrado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "imprevistos_frente_id_fkey"
      columns: ["frente_id"]
isOneToOne: false
      referencedRelation: "frentes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "imprevistos_partida_id_fkey"
      columns: ["partida_id"]
isOneToOne: false
      referencedRelation: "partidas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "imprevistos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "imprevistos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "imprevistos_registrado_por_fkey"
      columns: ["registrado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"material_proveedores": {
                  Row: {
                    "descripcion_proveedor": string | null,"fecha_precio": string | null,"id": string,"material_id": string,"notas": string | null,"precio_lista": number | null,"proveedor_id": string,"sku": string | null,"unidad": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "descripcion_proveedor"?: string | null,"fecha_precio"?: string | null,"id"?: string,"material_id": string,"notas"?: string | null,"precio_lista"?: number | null,"proveedor_id": string,"sku"?: string | null,"unidad"?: string | null
                  }
                  Update: {
                    "descripcion_proveedor"?: string | null,"fecha_precio"?: string | null,"id"?: string,"material_id"?: string,"notas"?: string | null,"precio_lista"?: number | null,"proveedor_id"?: string,"sku"?: string | null,"unidad"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_proveedores_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "material_proveedores_proveedor_id_fkey"
      columns: ["proveedor_id"]
isOneToOne: false
      referencedRelation: "proveedores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "material_proveedores_unidad_fkey"
      columns: ["unidad"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    }
                  ]
                },"material_unidades": {
                  Row: {
                    "factor": number,"material_id": string,"unidad": string
                  }
                  ComputedFields: never
                  Insert: {
                    "factor": number,"material_id": string,"unidad": string
                  }
                  Update: {
                    "factor"?: number,"material_id"?: string,"unidad"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_unidades_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "material_unidades_unidad_fkey"
      columns: ["unidad"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    }
                  ]
                },"materiales": {
                  Row: {
                    "activo": boolean,"categoria": string,"codigo": string,"creado_en": string,"creado_por": string | null,"descripcion": string,"especificacion": string | null,"foto": string | null,"foto_fuente": string | null,"foto_propia": string | null,"id": string,"stock_minimo": number,"unidad_base": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"categoria"?: string,"codigo": string,"creado_en"?: string,"creado_por"?: string | null,"descripcion": string,"especificacion"?: string | null,"foto"?: string | null,"foto_fuente"?: string | null,"foto_propia"?: string | null,"id"?: string,"stock_minimo"?: number,"unidad_base": string
                  }
                  Update: {
                    "activo"?: boolean,"categoria"?: string,"codigo"?: string,"creado_en"?: string,"creado_por"?: string | null,"descripcion"?: string,"especificacion"?: string | null,"foto"?: string | null,"foto_fuente"?: string | null,"foto_propia"?: string | null,"id"?: string,"stock_minimo"?: number,"unidad_base"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "materiales_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "materiales_unidad_base_fkey"
      columns: ["unidad_base"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    }
                  ]
                },"minimos_proyecto": {
                  Row: {
                    "actualizado_en": string,"actualizado_por": string | null,"id": string,"material_id": string,"proyecto_id": string,"stock_minimo": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"actualizado_por"?: string | null,"id"?: string,"material_id": string,"proyecto_id": string,"stock_minimo": number
                  }
                  Update: {
                    "actualizado_en"?: string,"actualizado_por"?: string | null,"id"?: string,"material_id"?: string,"proyecto_id"?: string,"stock_minimo"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "minimos_proyecto_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "minimos_proyecto_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "minimos_proyecto_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "minimos_proyecto_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"movimiento_lineas": {
                  Row: {
                    "cantidad": number,"delta_base": number,"factor": number,"id": string,"material_id": string,"movimiento_id": string,"proyecto_id": string,"requisicion_linea_id": string | null,"unidad": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cantidad": number,"delta_base": number,"factor": number,"id"?: string,"material_id": string,"movimiento_id": string,"proyecto_id": string,"requisicion_linea_id"?: string | null,"unidad": string
                  }
                  Update: {
                    "cantidad"?: number,"delta_base"?: number,"factor"?: number,"id"?: string,"material_id"?: string,"movimiento_id"?: string,"proyecto_id"?: string,"requisicion_linea_id"?: string | null,"unidad"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "movimiento_lineas_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_lineas_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: false
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_lineas_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: false
      referencedRelation: "v_kardex"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "movimiento_lineas_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: false
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "movimiento_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "movimiento_lineas_requisicion_linea_id_fkey"
      columns: ["requisicion_linea_id"]
isOneToOne: false
      referencedRelation: "requisicion_lineas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_lineas_unidad_fkey"
      columns: ["unidad"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    }
                  ]
                },"movimiento_lineas_costo": {
                  Row: {
                    "costo_estimado": boolean,"costo_unitario_base": number,"linea_id": string,"proyecto_id": string,"valor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "costo_estimado"?: boolean,"costo_unitario_base": number,"linea_id": string,"proyecto_id": string,"valor": number
                  }
                  Update: {
                    "costo_estimado"?: boolean,"costo_unitario_base"?: number,"linea_id"?: string,"proyecto_id"?: string,"valor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "movimiento_lineas_costo_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: true
      referencedRelation: "movimiento_lineas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_lineas_costo_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["linea_id"]
    },{
      foreignKeyName: "movimiento_lineas_costo_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["linea_id"]
    },{
      foreignKeyName: "movimiento_lineas_costo_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_lineas_costo_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"movimiento_partida": {
                  Row: {
                    "asignado_en": string,"asignado_por": string,"movimiento_id": string,"partida_id": string,"proyecto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asignado_en"?: string,"asignado_por"?: string,"movimiento_id": string,"partida_id": string,"proyecto_id": string
                  }
                  Update: {
                    "asignado_en"?: string,"asignado_por"?: string,"movimiento_id"?: string,"partida_id"?: string,"proyecto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "movimiento_partida_asignado_por_fkey"
      columns: ["asignado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_partida_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: true
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_partida_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "movimiento_partida_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "movimiento_partida_partida_id_fkey"
      columns: ["partida_id"]
isOneToOne: false
      referencedRelation: "partidas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_partida_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_partida_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"movimientos": {
                  Row: {
                    "clave_envio": string | null,"compra_urgente_id": string | null,"comprobante_ruta": string | null,"destino": string | null,"documento_numero": string | null,"documento_tipo": Database["public"]['Enums']["tipo_documento"] | null,"fecha": string,"frente_id": string | null,"id": string,"motivo": string | null,"movimiento_revertido_id": string | null,"notas": string | null,"numero": number,"numero_oc": string | null,"persona_nombre": string | null,"persona_usuario_id": string | null,"proveedor_id": string | null,"proyecto_id": string,"registrado_por": string,"requiere_revision": boolean,"requisicion_id": string | null,"tipo": Database["public"]['Enums']["tipo_movimiento"],"ubicacion_obra": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "clave_envio"?: string | null,"compra_urgente_id"?: string | null,"comprobante_ruta"?: string | null,"destino"?: string | null,"documento_numero"?: string | null,"documento_tipo"?: Database["public"]['Enums']["tipo_documento"] | null,"fecha"?: string,"frente_id"?: string | null,"id"?: string,"motivo"?: string | null,"movimiento_revertido_id"?: string | null,"notas"?: string | null,"numero"?: never,"numero_oc"?: string | null,"persona_nombre"?: string | null,"persona_usuario_id"?: string | null,"proveedor_id"?: string | null,"proyecto_id": string,"registrado_por": string,"requiere_revision"?: boolean,"requisicion_id"?: string | null,"tipo": Database["public"]['Enums']["tipo_movimiento"],"ubicacion_obra"?: string | null
                  }
                  Update: {
                    "clave_envio"?: string | null,"compra_urgente_id"?: string | null,"comprobante_ruta"?: string | null,"destino"?: string | null,"documento_numero"?: string | null,"documento_tipo"?: Database["public"]['Enums']["tipo_documento"] | null,"fecha"?: string,"frente_id"?: string | null,"id"?: string,"motivo"?: string | null,"movimiento_revertido_id"?: string | null,"notas"?: string | null,"numero"?: never,"numero_oc"?: string | null,"persona_nombre"?: string | null,"persona_usuario_id"?: string | null,"proveedor_id"?: string | null,"proyecto_id"?: string,"registrado_por"?: string,"requiere_revision"?: boolean,"requisicion_id"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_movimiento"],"ubicacion_obra"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "movimientos_compra_urgente_id_fkey"
      columns: ["compra_urgente_id"]
isOneToOne: true
      referencedRelation: "compras_urgentes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_frente_id_fkey"
      columns: ["frente_id"]
isOneToOne: false
      referencedRelation: "frentes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_movimiento_revertido_id_fkey"
      columns: ["movimiento_revertido_id"]
isOneToOne: true
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_movimiento_revertido_id_fkey"
      columns: ["movimiento_revertido_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "movimientos_movimiento_revertido_id_fkey"
      columns: ["movimiento_revertido_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "movimientos_persona_usuario_id_fkey"
      columns: ["persona_usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_proveedor_id_fkey"
      columns: ["proveedor_id"]
isOneToOne: false
      referencedRelation: "proveedores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "movimientos_registrado_por_fkey"
      columns: ["registrado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_requisicion_id_fkey"
      columns: ["requisicion_id"]
isOneToOne: false
      referencedRelation: "requisiciones"
      referencedColumns: ["id"]
    }
                  ]
                },"partida_montos": {
                  Row: {
                    "actualizado_en": string,"indirectos_usd": number,"mano_obra_usd": number,"materiales_usd": number,"partida_id": string,"proyecto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"indirectos_usd"?: number,"mano_obra_usd"?: number,"materiales_usd"?: number,"partida_id": string,"proyecto_id": string
                  }
                  Update: {
                    "actualizado_en"?: string,"indirectos_usd"?: number,"mano_obra_usd"?: number,"materiales_usd"?: number,"partida_id"?: string,"proyecto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "partida_montos_partida_id_fkey"
      columns: ["partida_id"]
isOneToOne: true
      referencedRelation: "partidas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "partida_montos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "partida_montos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"partidas": {
                  Row: {
                    "codigo": string | null,"creado_en": string,"creado_por": string | null,"id": string,"nombre": string,"proyecto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "codigo"?: string | null,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"nombre": string,"proyecto_id": string
                  }
                  Update: {
                    "codigo"?: string | null,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"nombre"?: string,"proyecto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "partidas_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "partidas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "partidas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"perfiles": {
                  Row: {
                    "activo": boolean,"correo": string,"creado_en": string,"es_admin": boolean,"es_ceo": boolean,"es_invitado": boolean,"id": string,"nombre": string,"telefono": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"correo": string,"creado_en"?: string,"es_admin"?: boolean,"es_ceo"?: boolean,"es_invitado"?: boolean,"id": string,"nombre": string,"telefono"?: string | null
                  }
                  Update: {
                    "activo"?: boolean,"correo"?: string,"creado_en"?: string,"es_admin"?: boolean,"es_ceo"?: boolean,"es_invitado"?: boolean,"id"?: string,"nombre"?: string,"telefono"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"prestamos": {
                  Row: {
                    "devolver_antes_de": string | null,"entregado_en": string,"entregado_por": string,"herramienta_id": string,"id": string,"notas": string | null,"proyecto_id": string,"responsable_nombre": string | null,"responsable_usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "devolver_antes_de"?: string | null,"entregado_en"?: string,"entregado_por": string,"herramienta_id": string,"id"?: string,"notas"?: string | null,"proyecto_id": string,"responsable_nombre"?: string | null,"responsable_usuario_id"?: string | null
                  }
                  Update: {
                    "devolver_antes_de"?: string | null,"entregado_en"?: string,"entregado_por"?: string,"herramienta_id"?: string,"id"?: string,"notas"?: string | null,"proyecto_id"?: string,"responsable_nombre"?: string | null,"responsable_usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "prestamos_entregado_por_fkey"
      columns: ["entregado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prestamos_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prestamos_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "v_herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prestamos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prestamos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "prestamos_responsable_usuario_id_fkey"
      columns: ["responsable_usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"presupuestos": {
                  Row: {
                    "actualizado_en": string,"monto_usd": number,"proyecto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"monto_usd": number,"proyecto_id": string
                  }
                  Update: {
                    "actualizado_en"?: string,"monto_usd"?: number,"proyecto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "presupuestos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: true
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "presupuestos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: true
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"proveedores": {
                  Row: {
                    "activo": boolean,"contacto": string | null,"correo": string | null,"creado_en": string,"id": string,"nit": string | null,"nombre": string,"nrc": string | null,"telefono": string | null,"tipo": Database["public"]['Enums']["tipo_proveedor"]
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"contacto"?: string | null,"correo"?: string | null,"creado_en"?: string,"id"?: string,"nit"?: string | null,"nombre": string,"nrc"?: string | null,"telefono"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_proveedor"]
                  }
                  Update: {
                    "activo"?: boolean,"contacto"?: string | null,"correo"?: string | null,"creado_en"?: string,"id"?: string,"nit"?: string | null,"nombre"?: string,"nrc"?: string | null,"telefono"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_proveedor"]
                  }
                  Relationships: [
                    
                  ]
                },"proyecto_miembros": {
                  Row: {
                    "ajustes": boolean,"aprobar_requisiciones": boolean,"asignado_en": string,"compras_urgentes": boolean,"exportar": boolean,"proyecto_id": string,"rol": Database["public"]['Enums']["rol_proyecto"],"usuario_id": string,"ver_costos": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "ajustes"?: boolean,"aprobar_requisiciones"?: boolean,"asignado_en"?: string,"compras_urgentes"?: boolean,"exportar"?: boolean,"proyecto_id": string,"rol": Database["public"]['Enums']["rol_proyecto"],"usuario_id": string,"ver_costos"?: boolean
                  }
                  Update: {
                    "ajustes"?: boolean,"aprobar_requisiciones"?: boolean,"asignado_en"?: string,"compras_urgentes"?: boolean,"exportar"?: boolean,"proyecto_id"?: string,"rol"?: Database["public"]['Enums']["rol_proyecto"],"usuario_id"?: string,"ver_costos"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "proyecto_miembros_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proyecto_miembros_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "proyecto_miembros_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"proyectos": {
                  Row: {
                    "archivado_en": string | null,"archivado_por": string | null,"cliente": string | null,"codigo": string,"creado_en": string,"creado_por": string | null,"encargado_bodega_id": string | null,"estado": Database["public"]['Enums']["estado_proyecto"],"fecha_fin": string | null,"fecha_inicio": string | null,"id": string,"latitud": number | null,"longitud": number | null,"nombre": string,"ubicacion": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archivado_en"?: string | null,"archivado_por"?: string | null,"cliente"?: string | null,"codigo": string,"creado_en"?: string,"creado_por"?: string | null,"encargado_bodega_id"?: string | null,"estado"?: Database["public"]['Enums']["estado_proyecto"],"fecha_fin"?: string | null,"fecha_inicio"?: string | null,"id"?: string,"latitud"?: number | null,"longitud"?: number | null,"nombre": string,"ubicacion"?: string | null
                  }
                  Update: {
                    "archivado_en"?: string | null,"archivado_por"?: string | null,"cliente"?: string | null,"codigo"?: string,"creado_en"?: string,"creado_por"?: string | null,"encargado_bodega_id"?: string | null,"estado"?: Database["public"]['Enums']["estado_proyecto"],"fecha_fin"?: string | null,"fecha_inicio"?: string | null,"id"?: string,"latitud"?: number | null,"longitud"?: number | null,"nombre"?: string,"ubicacion"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "proyectos_archivado_por_fkey"
      columns: ["archivado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proyectos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proyectos_encargado_bodega_id_fkey"
      columns: ["encargado_bodega_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"recolecciones": {
                  Row: {
                    "foto_ruta": string | null,"id": string,"notas": string | null,"proyecto_id": string,"recogido_en": string,"recogido_por": string,"requisicion_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "foto_ruta"?: string | null,"id"?: string,"notas"?: string | null,"proyecto_id": string,"recogido_en"?: string,"recogido_por"?: string,"requisicion_id": string
                  }
                  Update: {
                    "foto_ruta"?: string | null,"id"?: string,"notas"?: string | null,"proyecto_id"?: string,"recogido_en"?: string,"recogido_por"?: string,"requisicion_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recolecciones_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recolecciones_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "recolecciones_recogido_por_fkey"
      columns: ["recogido_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recolecciones_requisicion_id_fkey"
      columns: ["requisicion_id"]
isOneToOne: false
      referencedRelation: "requisiciones"
      referencedColumns: ["id"]
    }
                  ]
                },"requisicion_lineas": {
                  Row: {
                    "cantidad": number,"cantidad_base": number,"cantidad_comprada_base": number | null,"cantidad_solicitada": number | null,"factor": number,"frente_id": string | null,"id": string,"material_id": string,"motivo_ajuste": string | null,"notas": string | null,"proyecto_id": string,"requisicion_id": string,"unidad": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cantidad": number,"cantidad_base": number,"cantidad_comprada_base"?: number | null,"cantidad_solicitada"?: number | null,"factor": number,"frente_id"?: string | null,"id"?: string,"material_id": string,"motivo_ajuste"?: string | null,"notas"?: string | null,"proyecto_id": string,"requisicion_id": string,"unidad": string
                  }
                  Update: {
                    "cantidad"?: number,"cantidad_base"?: number,"cantidad_comprada_base"?: number | null,"cantidad_solicitada"?: number | null,"factor"?: number,"frente_id"?: string | null,"id"?: string,"material_id"?: string,"motivo_ajuste"?: string | null,"notas"?: string | null,"proyecto_id"?: string,"requisicion_id"?: string,"unidad"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "requisicion_lineas_frente_id_fkey"
      columns: ["frente_id"]
isOneToOne: false
      referencedRelation: "frentes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_lineas_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "requisicion_lineas_requisicion_id_fkey"
      columns: ["requisicion_id"]
isOneToOne: false
      referencedRelation: "requisiciones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_lineas_unidad_fkey"
      columns: ["unidad"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    }
                  ]
                },"requisicion_lineas_quitadas": {
                  Row: {
                    "cantidad": number,"frente_id": string | null,"id": string,"material_id": string,"motivo": string,"notas": string | null,"proyecto_id": string,"quitada_en": string,"quitada_por": string | null,"requisicion_id": string,"unidad": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cantidad": number,"frente_id"?: string | null,"id"?: string,"material_id": string,"motivo": string,"notas"?: string | null,"proyecto_id": string,"quitada_en"?: string,"quitada_por"?: string | null,"requisicion_id": string,"unidad": string
                  }
                  Update: {
                    "cantidad"?: number,"frente_id"?: string | null,"id"?: string,"material_id"?: string,"motivo"?: string,"notas"?: string | null,"proyecto_id"?: string,"quitada_en"?: string,"quitada_por"?: string | null,"requisicion_id"?: string,"unidad"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "requisicion_lineas_quitadas_frente_id_fkey"
      columns: ["frente_id"]
isOneToOne: false
      referencedRelation: "frentes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_lineas_quitadas_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_lineas_quitadas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_lineas_quitadas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "requisicion_lineas_quitadas_quitada_por_fkey"
      columns: ["quitada_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_lineas_quitadas_requisicion_id_fkey"
      columns: ["requisicion_id"]
isOneToOne: false
      referencedRelation: "requisiciones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_lineas_quitadas_unidad_fkey"
      columns: ["unidad"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    }
                  ]
                },"requisicion_precios": {
                  Row: {
                    "linea_id": string,"precio_unitario_base": number,"proyecto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "linea_id": string,"precio_unitario_base": number,"proyecto_id": string
                  }
                  Update: {
                    "linea_id"?: string,"precio_unitario_base"?: number,"proyecto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "requisicion_precios_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: true
      referencedRelation: "requisicion_lineas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_precios_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisicion_precios_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"requisiciones": {
                  Row: {
                    "comprada_en": string | null,"comprada_por": string | null,"cotizacion_id": string | null,"creado_en": string,"creado_por": string,"decidido_en": string | null,"decidido_por": string | null,"enviada_en": string | null,"estado": Database["public"]['Enums']["estado_requisicion"],"id": string,"motivo_rechazo": string | null,"necesaria_para": string | null,"notas": string | null,"numero": number,"numero_oc": string | null,"partida_id": string | null,"proveedor_id": string | null,"proyecto_id": string,"recibida_en": string | null,"titulo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comprada_en"?: string | null,"comprada_por"?: string | null,"cotizacion_id"?: string | null,"creado_en"?: string,"creado_por"?: string,"decidido_en"?: string | null,"decidido_por"?: string | null,"enviada_en"?: string | null,"estado"?: Database["public"]['Enums']["estado_requisicion"],"id"?: string,"motivo_rechazo"?: string | null,"necesaria_para"?: string | null,"notas"?: string | null,"numero"?: never,"numero_oc"?: string | null,"partida_id"?: string | null,"proveedor_id"?: string | null,"proyecto_id": string,"recibida_en"?: string | null,"titulo": string
                  }
                  Update: {
                    "comprada_en"?: string | null,"comprada_por"?: string | null,"cotizacion_id"?: string | null,"creado_en"?: string,"creado_por"?: string,"decidido_en"?: string | null,"decidido_por"?: string | null,"enviada_en"?: string | null,"estado"?: Database["public"]['Enums']["estado_requisicion"],"id"?: string,"motivo_rechazo"?: string | null,"necesaria_para"?: string | null,"notas"?: string | null,"numero"?: never,"numero_oc"?: string | null,"partida_id"?: string | null,"proveedor_id"?: string | null,"proyecto_id"?: string,"recibida_en"?: string | null,"titulo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "requisiciones_comprada_por_fkey"
      columns: ["comprada_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisiciones_cotizacion_id_fkey"
      columns: ["cotizacion_id"]
isOneToOne: false
      referencedRelation: "cotizaciones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisiciones_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisiciones_decidido_por_fkey"
      columns: ["decidido_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisiciones_partida_id_fkey"
      columns: ["partida_id"]
isOneToOne: false
      referencedRelation: "partidas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisiciones_proveedor_id_fkey"
      columns: ["proveedor_id"]
isOneToOne: false
      referencedRelation: "proveedores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisiciones_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requisiciones_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"revisiones_entrada": {
                  Row: {
                    "comentario": string,"movimiento_id": string,"proyecto_id": string,"revisado_en": string,"revisado_por": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comentario": string,"movimiento_id": string,"proyecto_id": string,"revisado_en"?: string,"revisado_por": string
                  }
                  Update: {
                    "comentario"?: string,"movimiento_id"?: string,"proyecto_id"?: string,"revisado_en"?: string,"revisado_por"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "revisiones_entrada_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: true
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revisiones_entrada_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "revisiones_entrada_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "revisiones_entrada_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revisiones_entrada_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "revisiones_entrada_revisado_por_fkey"
      columns: ["revisado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"saldos": {
                  Row: {
                    "actualizado_en": string,"cantidad": number,"material_id": string,"proyecto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"cantidad"?: number,"material_id": string,"proyecto_id": string
                  }
                  Update: {
                    "actualizado_en"?: string,"cantidad"?: number,"material_id"?: string,"proyecto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saldos_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saldos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saldos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"saldos_costo": {
                  Row: {
                    "costo_promedio": number,"material_id": string,"proyecto_id": string,"valor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "costo_promedio"?: number,"material_id": string,"proyecto_id": string,"valor"?: number
                  }
                  Update: {
                    "costo_promedio"?: number,"material_id"?: string,"proyecto_id"?: string,"valor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "saldos_costo_proyecto_id_material_id_fkey"
      columns: ["proyecto_id","material_id"]
isOneToOne: true
      referencedRelation: "saldos"
      referencedColumns: ["proyecto_id","material_id"]
    },{
      foreignKeyName: "saldos_costo_proyecto_id_material_id_fkey"
      columns: ["proyecto_id","material_id"]
isOneToOne: true
      referencedRelation: "v_existencias"
      referencedColumns: ["proyecto_id","material_id"]
    }
                  ]
                },"solicitudes_herramienta": {
                  Row: {
                    "atendido_en": string | null,"atendido_por": string | null,"devolver_antes_de": string | null,"estado": Database["public"]['Enums']["estado_solicitud_herramienta"],"herramienta_id": string,"id": string,"notas": string | null,"numero": number,"prestamo_id": string | null,"proyecto_id": string,"respuesta": string | null,"solicitado_en": string,"solicitado_por": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atendido_en"?: string | null,"atendido_por"?: string | null,"devolver_antes_de"?: string | null,"estado"?: Database["public"]['Enums']["estado_solicitud_herramienta"],"herramienta_id": string,"id"?: string,"notas"?: string | null,"numero"?: never,"prestamo_id"?: string | null,"proyecto_id": string,"respuesta"?: string | null,"solicitado_en"?: string,"solicitado_por": string
                  }
                  Update: {
                    "atendido_en"?: string | null,"atendido_por"?: string | null,"devolver_antes_de"?: string | null,"estado"?: Database["public"]['Enums']["estado_solicitud_herramienta"],"herramienta_id"?: string,"id"?: string,"notas"?: string | null,"numero"?: never,"prestamo_id"?: string | null,"proyecto_id"?: string,"respuesta"?: string | null,"solicitado_en"?: string,"solicitado_por"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "solicitudes_herramienta_atendido_por_fkey"
      columns: ["atendido_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitudes_herramienta_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitudes_herramienta_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "v_herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitudes_herramienta_prestamo_id_fkey"
      columns: ["prestamo_id"]
isOneToOne: true
      referencedRelation: "prestamos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitudes_herramienta_prestamo_id_fkey"
      columns: ["prestamo_id"]
isOneToOne: true
      referencedRelation: "v_herramientas"
      referencedColumns: ["prestamo_id"]
    },{
      foreignKeyName: "solicitudes_herramienta_prestamo_id_fkey"
      columns: ["prestamo_id"]
isOneToOne: true
      referencedRelation: "v_prestamos"
      referencedColumns: ["prestamo_id"]
    },{
      foreignKeyName: "solicitudes_herramienta_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitudes_herramienta_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "solicitudes_herramienta_solicitado_por_fkey"
      columns: ["solicitado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sugerencias": {
                  Row: {
                    "creado_en": string,"id": number,"mensaje": string,"respondida_en": string | null,"respondida_por": string | null,"respuesta": string | null,"tipo": Database["public"]['Enums']["tipo_sugerencia"],"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"id"?: never,"mensaje": string,"respondida_en"?: string | null,"respondida_por"?: string | null,"respuesta"?: string | null,"tipo": Database["public"]['Enums']["tipo_sugerencia"],"usuario_id"?: string
                  }
                  Update: {
                    "creado_en"?: string,"id"?: never,"mensaje"?: string,"respondida_en"?: string | null,"respondida_por"?: string | null,"respuesta"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_sugerencia"],"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sugerencias_respondida_por_fkey"
      columns: ["respondida_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sugerencias_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"traslado_lineas": {
                  Row: {
                    "cantidad": number,"cantidad_base": number,"cantidad_recibida": number | null,"cantidad_recibida_base": number | null,"factor": number,"id": string,"linea_salida_id": string,"material_id": string,"proyecto_id": string,"traslado_id": string,"unidad": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cantidad": number,"cantidad_base": number,"cantidad_recibida"?: number | null,"cantidad_recibida_base"?: number | null,"factor": number,"id"?: string,"linea_salida_id": string,"material_id": string,"proyecto_id": string,"traslado_id": string,"unidad": string
                  }
                  Update: {
                    "cantidad"?: number,"cantidad_base"?: number,"cantidad_recibida"?: number | null,"cantidad_recibida_base"?: number | null,"factor"?: number,"id"?: string,"linea_salida_id"?: string,"material_id"?: string,"proyecto_id"?: string,"traslado_id"?: string,"unidad"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "traslado_lineas_linea_salida_id_fkey"
      columns: ["linea_salida_id"]
isOneToOne: true
      referencedRelation: "movimiento_lineas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslado_lineas_linea_salida_id_fkey"
      columns: ["linea_salida_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["linea_id"]
    },{
      foreignKeyName: "traslado_lineas_linea_salida_id_fkey"
      columns: ["linea_salida_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["linea_id"]
    },{
      foreignKeyName: "traslado_lineas_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslado_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslado_lineas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "traslado_lineas_traslado_id_fkey"
      columns: ["traslado_id"]
isOneToOne: false
      referencedRelation: "traslados"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslado_lineas_unidad_fkey"
      columns: ["unidad"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    }
                  ]
                },"traslados": {
                  Row: {
                    "cancelado_en": string | null,"cancelado_por": string | null,"destino_nombre": string,"enviado_en": string,"enviado_por": string,"estado": Database["public"]['Enums']["estado_traslado"],"id": string,"motivo": string,"motivo_cancelacion": string | null,"movimiento_cancelacion_id": string | null,"movimiento_entrada_id": string | null,"movimiento_salida_id": string,"notas": string | null,"notas_recepcion": string | null,"numero": number,"origen_nombre": string,"proyecto_destino": string,"proyecto_id": string,"recibido_en": string | null,"recibido_por": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelado_en"?: string | null,"cancelado_por"?: string | null,"destino_nombre": string,"enviado_en"?: string,"enviado_por": string,"estado"?: Database["public"]['Enums']["estado_traslado"],"id"?: string,"motivo": string,"motivo_cancelacion"?: string | null,"movimiento_cancelacion_id"?: string | null,"movimiento_entrada_id"?: string | null,"movimiento_salida_id": string,"notas"?: string | null,"notas_recepcion"?: string | null,"numero"?: never,"origen_nombre": string,"proyecto_destino": string,"proyecto_id": string,"recibido_en"?: string | null,"recibido_por"?: string | null
                  }
                  Update: {
                    "cancelado_en"?: string | null,"cancelado_por"?: string | null,"destino_nombre"?: string,"enviado_en"?: string,"enviado_por"?: string,"estado"?: Database["public"]['Enums']["estado_traslado"],"id"?: string,"motivo"?: string,"motivo_cancelacion"?: string | null,"movimiento_cancelacion_id"?: string | null,"movimiento_entrada_id"?: string | null,"movimiento_salida_id"?: string,"notas"?: string | null,"notas_recepcion"?: string | null,"numero"?: never,"origen_nombre"?: string,"proyecto_destino"?: string,"proyecto_id"?: string,"recibido_en"?: string | null,"recibido_por"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "traslados_cancelado_por_fkey"
      columns: ["cancelado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslados_enviado_por_fkey"
      columns: ["enviado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslados_movimiento_cancelacion_id_fkey"
      columns: ["movimiento_cancelacion_id"]
isOneToOne: true
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslados_movimiento_cancelacion_id_fkey"
      columns: ["movimiento_cancelacion_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "traslados_movimiento_cancelacion_id_fkey"
      columns: ["movimiento_cancelacion_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "traslados_movimiento_entrada_id_fkey"
      columns: ["movimiento_entrada_id"]
isOneToOne: true
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslados_movimiento_entrada_id_fkey"
      columns: ["movimiento_entrada_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "traslados_movimiento_entrada_id_fkey"
      columns: ["movimiento_entrada_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "traslados_movimiento_salida_id_fkey"
      columns: ["movimiento_salida_id"]
isOneToOne: true
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslados_movimiento_salida_id_fkey"
      columns: ["movimiento_salida_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "traslados_movimiento_salida_id_fkey"
      columns: ["movimiento_salida_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "traslados_proyecto_destino_fkey"
      columns: ["proyecto_destino"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslados_proyecto_destino_fkey"
      columns: ["proyecto_destino"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "traslados_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traslados_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "traslados_recibido_por_fkey"
      columns: ["recibido_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"unidades": {
                  Row: {
                    "codigo": string,"nombre": string,"tipo": Database["public"]['Enums']["tipo_unidad"]
                  }
                  ComputedFields: never
                  Insert: {
                    "codigo": string,"nombre": string,"tipo": Database["public"]['Enums']["tipo_unidad"]
                  }
                  Update: {
                    "codigo"?: string,"nombre"?: string,"tipo"?: Database["public"]['Enums']["tipo_unidad"]
                  }
                  Relationships: [
                    
                  ]
                },"valorizaciones": {
                  Row: {
                    "aplicado_a": string,"costo_anterior": number,"costo_nuevo": number,"delta_valor": number,"id": string,"linea_id": string,"nota": string | null,"proyecto_id": string,"registrado_en": string,"registrado_por": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aplicado_a": string,"costo_anterior": number,"costo_nuevo": number,"delta_valor": number,"id"?: string,"linea_id": string,"nota"?: string | null,"proyecto_id": string,"registrado_en"?: string,"registrado_por": string
                  }
                  Update: {
                    "aplicado_a"?: string,"costo_anterior"?: number,"costo_nuevo"?: number,"delta_valor"?: number,"id"?: string,"linea_id"?: string,"nota"?: string | null,"proyecto_id"?: string,"registrado_en"?: string,"registrado_por"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "valorizaciones_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: true
      referencedRelation: "movimiento_lineas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "valorizaciones_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["linea_id"]
    },{
      foreignKeyName: "valorizaciones_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["linea_id"]
    },{
      foreignKeyName: "valorizaciones_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "valorizaciones_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "valorizaciones_registrado_por_fkey"
      columns: ["registrado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "v_consumo_material": {
                  Row: {
                    "ajustes": number | null,"categoria": string,"codigo": string,"consumido": number | null,"descripcion": string,"existencia": number | null,"material_id": string,"proyecto_id": string,"recibido": number | null,"trasladado": number | null,"unidad_base": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "materiales_unidad_base_fkey"
      columns: ["unidad_base"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    },{
      foreignKeyName: "movimiento_lineas_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"v_costos_material": {
                  Row: {
                    "ajustes_usd": number | null,"categoria": string,"codigo": string,"consumido_usd": number | null,"descripcion": string,"existencia_usd": number | null,"material_id": string | null,"proyecto_id": string | null,"recibido_usd": number | null,"trasladado_usd": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_costos_proyecto": {
                  Row: {
                    "ajustes_usd": number | null,"codigo": string,"consumido_pct_presupuesto": number | null,"consumido_usd": number | null,"estado": Database["public"]['Enums']["estado_proyecto"],"existencia_usd": number | null,"nombre": string,"presupuesto_usd": number | null,"proyecto_id": string,"recibido_usd": number | null,"trasladado_usd": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_existencias": {
                  Row: {
                    "actualizado_en": string,"bajo_minimo": boolean | null,"cantidad": number,"categoria": string,"codigo": string,"descripcion": string,"material_id": string,"minimo_catalogo": number,"minimo_propio": boolean | null,"proyecto_id": string,"stock_minimo": number | null,"unidad_base": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "materiales_unidad_base_fkey"
      columns: ["unidad_base"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    },{
      foreignKeyName: "saldos_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saldos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saldos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"v_existencias_valor": {
                  Row: {
                    "costo_promedio": number,"material_id": string,"proyecto_id": string,"valor": number
                  }
                  ComputedFields: never
                  Insert: {
                           "costo_promedio"?: number | null,"material_id"?: string | null,"proyecto_id"?: string | null,"valor"?: number | null
                         }
                        Update: {
                           "costo_promedio"?: number | null,"material_id"?: string | null,"proyecto_id"?: string | null,"valor"?: number | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "saldos_costo_proyecto_id_material_id_fkey"
      columns: ["proyecto_id","material_id"]
isOneToOne: true
      referencedRelation: "saldos"
      referencedColumns: ["proyecto_id","material_id"]
    },{
      foreignKeyName: "saldos_costo_proyecto_id_material_id_fkey"
      columns: ["proyecto_id","material_id"]
isOneToOne: true
      referencedRelation: "v_existencias"
      referencedColumns: ["proyecto_id","material_id"]
    }
                  ]
                },"v_herramienta_cambios": {
                  Row: {
                    "a_estado": Database["public"]['Enums']["estado_herramienta"],"a_proyecto": string | null,"a_proyecto_id": string | null,"de_estado": Database["public"]['Enums']["estado_herramienta"],"de_proyecto": string | null,"de_proyecto_id": string | null,"herramienta_id": string,"id": string,"motivo": string,"registrado_en": string,"registrado_por": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "herramienta_cambios_a_proyecto_id_fkey"
      columns: ["a_proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "herramienta_cambios_a_proyecto_id_fkey"
      columns: ["a_proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "herramienta_cambios_de_proyecto_id_fkey"
      columns: ["de_proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "herramienta_cambios_de_proyecto_id_fkey"
      columns: ["de_proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "herramienta_cambios_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "herramienta_cambios_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "v_herramientas"
      referencedColumns: ["id"]
    }
                  ]
                },"v_herramientas": {
                  Row: {
                    "codigo": string,"devolver_antes_de": string | null,"entregado_en": string | null,"estado": Database["public"]['Enums']["estado_herramienta"],"id": string,"marca": string | null,"modelo": string | null,"nombre": string,"prestamo_id": string | null,"proyecto_id": string | null,"proyecto_nombre": string | null,"responsable": string | null,"serie": string | null,"vencida": boolean | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "herramientas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "herramientas_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"v_kardex": {
                  Row: {
                    "cantidad": number,"codigo": string,"comprobante_ruta": string | null,"concepto": Database["public"]['Enums']["tipo_movimiento"] | null,"delta_base": number,"descripcion": string,"destino": string | null,"documento_numero": string | null,"documento_tipo": Database["public"]['Enums']["tipo_documento"] | null,"fecha": string,"frente": string | null,"linea_id": string,"material_id": string,"motivo": string | null,"movimiento_id": string,"movimiento_revertido_id": string | null,"numero": number,"numero_oc": string | null,"persona": string | null,"proveedor": string | null,"proyecto_id": string,"registrado_por": string,"registrado_por_nombre": string | null,"requiere_revision": boolean,"saldo_base": number | null,"tipo": Database["public"]['Enums']["tipo_movimiento"],"ubicacion_obra": string | null,"unidad": string,"unidad_base": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "materiales_unidad_base_fkey"
      columns: ["unidad_base"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    },{
      foreignKeyName: "movimiento_lineas_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_lineas_unidad_fkey"
      columns: ["unidad"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    },{
      foreignKeyName: "movimientos_movimiento_revertido_id_fkey"
      columns: ["movimiento_revertido_id"]
isOneToOne: true
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_movimiento_revertido_id_fkey"
      columns: ["movimiento_revertido_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "movimientos_movimiento_revertido_id_fkey"
      columns: ["movimiento_revertido_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["movimiento_id"]
    },{
      foreignKeyName: "movimientos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "movimientos_registrado_por_fkey"
      columns: ["registrado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"v_kardex_costo": {
                  Row: {
                    "ajuste_valorizacion": number | null,"costo_estimado": boolean,"costo_real": number | null,"costo_unitario_base": number,"linea_id": string,"proyecto_id": string,"valor": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "movimiento_lineas_costo_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: true
      referencedRelation: "movimiento_lineas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_lineas_costo_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: true
      referencedRelation: "v_kardex"
      referencedColumns: ["linea_id"]
    },{
      foreignKeyName: "movimiento_lineas_costo_linea_id_fkey"
      columns: ["linea_id"]
isOneToOne: true
      referencedRelation: "v_lineas_movimiento"
      referencedColumns: ["linea_id"]
    },{
      foreignKeyName: "movimiento_lineas_costo_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_lineas_costo_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"v_lineas_movimiento": {
                  Row: {
                    "cantidad": number,"concepto": Database["public"]['Enums']["tipo_movimiento"] | null,"delta_base": number,"factor": number,"fecha": string,"linea_id": string,"material_id": string,"movimiento_id": string,"numero": number,"proyecto_id": string,"tipo": Database["public"]['Enums']["tipo_movimiento"],"unidad": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "movimiento_lineas_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materiales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimiento_lineas_unidad_fkey"
      columns: ["unidad"]
isOneToOne: false
      referencedRelation: "unidades"
      referencedColumns: ["codigo"]
    },{
      foreignKeyName: "movimientos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"v_prestamos": {
                  Row: {
                    "codigo": string,"condicion": Database["public"]['Enums']["condicion_herramienta"] | null,"devolver_antes_de": string | null,"devuelto_en": string | null,"entregado_en": string,"entregado_por": string | null,"herramienta": string,"herramienta_id": string,"notas": string | null,"prestamo_id": string,"proyecto_id": string,"recibido_por": string | null,"responsable": string | null,"vencida": boolean | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "prestamos_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prestamos_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "v_herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prestamos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prestamos_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    }
                  ]
                },"v_solicitudes_herramienta": {
                  Row: {
                    "atendido_en": string | null,"atendido_por": string | null,"codigo": string,"devolver_antes_de": string | null,"estado": Database["public"]['Enums']["estado_solicitud_herramienta"],"estado_herramienta": Database["public"]['Enums']["estado_herramienta"],"herramienta": string,"herramienta_id": string,"id": string,"notas": string | null,"numero": number,"prestamo_id": string | null,"proyecto_id": string,"respuesta": string | null,"solicitado_en": string,"solicitado_por": string,"solicitante": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "solicitudes_herramienta_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitudes_herramienta_herramienta_id_fkey"
      columns: ["herramienta_id"]
isOneToOne: false
      referencedRelation: "v_herramientas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitudes_herramienta_prestamo_id_fkey"
      columns: ["prestamo_id"]
isOneToOne: true
      referencedRelation: "prestamos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitudes_herramienta_prestamo_id_fkey"
      columns: ["prestamo_id"]
isOneToOne: true
      referencedRelation: "v_herramientas"
      referencedColumns: ["prestamo_id"]
    },{
      foreignKeyName: "solicitudes_herramienta_prestamo_id_fkey"
      columns: ["prestamo_id"]
isOneToOne: true
      referencedRelation: "v_prestamos"
      referencedColumns: ["prestamo_id"]
    },{
      foreignKeyName: "solicitudes_herramienta_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "proyectos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitudes_herramienta_proyecto_id_fkey"
      columns: ["proyecto_id"]
isOneToOne: false
      referencedRelation: "v_costos_proyecto"
      referencedColumns: ["proyecto_id"]
    },{
      foreignKeyName: "solicitudes_herramienta_solicitado_por_fkey"
      columns: ["solicitado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "admin_actualizar_usuario":
{ Args: { "p_activo"?: boolean,"p_es_admin"?: boolean,"p_nombre"?: string,"p_telefono"?: string,"p_usuario": string }; Returns: undefined
                           },
"admin_listar_usuarios":
{ Args: Record<PropertyKey, never>; Returns: {
              "activo": boolean,"correo": string,"creado_en": string,"es_admin": boolean,"es_ceo": boolean,"id": string,"invitado_en": string,"nombre": string,"pendiente": boolean,"proyectos": number,"telefono": string,"ultimo_ingreso": string
            }[]
                           },
"admin_marcar_ceo":
{ Args: { "p_es_ceo": boolean,"p_usuario": string }; Returns: undefined
                           },
"agregar_a_conteo":
{ Args: { "p_conteo": string,"p_material": string }; Returns: string
                           },
"aplicar_conteo":
{ Args: { "p_conteo": string,"p_motivo": string }; Returns: string
                           },
"archivar_proyecto":
{ Args: { "p_nota"?: string,"p_proyecto": string }; Returns: undefined
                           },
"asignar_partida":
{ Args: { "p_id": string,"p_partida": string,"p_tipo": string }; Returns: undefined
                           },
"cambiar_herramienta":
{ Args: { "p_estado": Database["public"]['Enums']["estado_herramienta"],"p_herramienta": string,"p_motivo": string,"p_proyecto": string }; Returns: undefined
                           },
"cancelar_conteo":
{ Args: { "p_conteo": string,"p_motivo": string }; Returns: undefined
                           },
"cancelar_solicitud_herramienta":
{ Args: { "p_solicitud": string }; Returns: undefined
                           },
"cancelar_traslado":
{ Args: { "p_motivo": string,"p_traslado": string }; Returns: string
                           },
"cargar_inventario_inicial":
{ Args: { "p_lineas": Json,"p_notas"?: string,"p_nuevos": Json,"p_proyecto": string }; Returns: string
                           },
"categorias_para_conteo":
{ Args: { "p_proyecto": string }; Returns: {
              "categoria": string,"materiales": number
            }[]
                           },
"cerrar_imprevisto":
{ Args: { "p_estado": string,"p_id": string,"p_nota": string }; Returns: undefined
                           },
"codigos_proveedor":
{ Args: Record<PropertyKey, never>; Returns: {
              "material_id": string,"proveedor": string,"sku": string
            }[]
                           },
"comparativo_cotizaciones":
{ Args: { "p_requisicion": string }; Returns: {
              "completa": boolean,"cotizacion_id": string,"credito_dias": number,"elegida": boolean,"entrega_dias": number,"fecha": string,"lineas_cotizadas": number,"lineas_totales": number,"mas_barata": boolean,"motivo_eleccion": string,"proveedor": string,"referencia": string,"subtotal_usd": number,"total_usd": number,"transporte": string,"transporte_usd": number,"valida_hasta": string,"vencida": boolean
            }[]
                           },
"contactos":
{ Args: { "p_ids": (string)[] }; Returns: {
              "correo": string,"id": string,"telefono": string
            }[]
                           },
"contar_material":
{ Args: { "p_cantidad": number,"p_linea": string,"p_nota"?: string,"p_unidad"?: string }; Returns: undefined
                           },
"decidir_compra_urgente":
{ Args: { "p_aceptar": boolean,"p_compra": string,"p_nota"?: string }; Returns: string
                           },
"decidir_requisicion":
{ Args: { "p_ajustes"?: Json,"p_aprobar": boolean,"p_motivo"?: string,"p_requisicion": string }; Returns: undefined
                           },
"descripciones_proveedor_oc":
{ Args: { "p_materiales": (string)[],"p_proveedor"?: string,"p_requisicion": string }; Returns: {
              "descripcion_proveedor": string,"material_id": string
            }[]
                           },
"despachar_solicitud_herramienta":
{ Args: { "p_devolver_antes_de"?: string,"p_notas"?: string,"p_solicitud": string }; Returns: string
                           },
"devolver_herramienta":
{ Args: { "p_condicion": Database["public"]['Enums']["condicion_herramienta"],"p_herramienta": string,"p_notas"?: string }; Returns: string
                           },
"elegir_cotizacion":
{ Args: { "p_cotizacion": string,"p_motivo"?: string }; Returns: undefined
                           },
"eliminar_documento":
{ Args: { "p_documento": string,"p_motivo": string }; Returns: undefined
                           },
"enviar_requisicion":
{ Args: { "p_requisicion": string }; Returns: undefined
                           },
"enviar_traslado":
{ Args: { "p_destino": string,"p_lineas": Json,"p_motivo": string,"p_notas"?: string,"p_proyecto": string }; Returns: string
                           },
"estado_frentes":
{ Args: { "p_proyecto": string }; Returns: {
              "activo": boolean,"codigo": string,"descripcion": string,"frente": string,"frente_id": string,"material_id": string,"orden": number,"pedido_base": number,"pendiente_base": number,"salido_base": number,"tipo": string,"unidad_base": string
            }[]
                           },
"estado_partidas":
{ Args: { "p_proyecto": string }; Returns: {
              "codigo": string,"comprometido_usd": number,"ejecutado_usd": number,"indirectos_usd": number,"lineas_sin_precio": number,"mano_obra_usd": number,"materiales_usd": number,"nombre": string,"partida_id": string
            }[]
                           },
"estado_presupuesto_frentes":
{ Args: { "p_proyecto": string }; Returns: {
              "activo": boolean,"asignado_usd": number,"comprometido_usd": number,"consumido_usd": number,"ejecutado_usd": number,"frente": string,"frente_id": string,"imprevistos_abiertos_usd": number,"lineas_estimadas": number,"lineas_sin_precio": number,"orden": number,"por_comprar_usd": number,"saldo_proyectado_usd": number,"tipo": string
            }[]
                           },
"fijar_minimo_proyecto":
{ Args: { "p_material": string,"p_minimo": number,"p_proyecto": string }; Returns: undefined
                           },
"frentes_completos":
{ Args: { "p_proyecto": string }; Returns: {
              "completo_desde": string,"frente": string,"frente_id": string,"total_lineas": number
            }[]
                           },
"guardar_cotizacion":
{ Args: { "p_cotizacion"?: string,"p_datos": Json,"p_lineas": Json,"p_requisicion": string }; Returns: string
                           },
"guardar_imprevisto":
{ Args: { "p_descripcion"?: string,"p_fecha"?: string,"p_frente"?: string,"p_id"?: string,"p_monto"?: number,"p_partida"?: string,"p_proyecto"?: string }; Returns: string
                           },
"indicadores_proyecto":
{ Args: { "p_desde": string,"p_hasta": string,"p_proyecto": string }; Returns: Json
                           },
"iniciar_conteo":
{ Args: { "p_categorias"?: (string)[],"p_notas"?: string,"p_proyecto": string }; Returns: string
                           },
"latido":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"limpiar_invitados":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"marcar_requisicion_comprada":
{ Args: { "p_lineas"?: Json,"p_numero_oc": string,"p_proveedor": string,"p_requisicion": string }; Returns: undefined
                           },
"material_recibido_reciente":
{ Args: { "p_proyecto": string }; Returns: {
              "cantidad_pendiente_base": number,"cantidad_recibida": number,"frente": string,"linea_id": string,"material_codigo": string,"material_descripcion": string,"movimiento_id": string,"numero": number,"recibido_en": string,"requisicion_id": string,"unidad": string,"unidad_base": string
            }[]
                           },
"mi_verificacion":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"obras_para_traslado":
{ Args: { "p_proyecto": string }; Returns: {
              "codigo": string,"id": string,"nombre": string
            }[]
                           },
"por_recoger":
{ Args: { "p_proyecto": string }; Returns: {
              "cantidad_pendiente": number,"cantidad_pendiente_base": number,"descripcion_proveedor": string,"frente": string,"material_codigo": string,"material_descripcion": string,"necesaria_para": string,"numero": number,"numero_oc": string,"proveedor": string,"proveedor_contacto": string,"proveedor_telefono": string,"recogido_sin_recibir": boolean,"requisicion_id": string,"titulo": string,"transporte": string,"ultima_recoleccion_en": string,"ultima_recoleccion_por": string,"unidad": string,"unidad_base": string
            }[]
                           },
"precios_pagados":
{ Args: { "p_material": string }; Returns: {
              "cantidad_base": number,"costo_estimado": boolean,"costo_unitario_base": number,"fecha": string,"numero_oc": string,"numero_requisicion": number,"proveedor": string,"proyecto_codigo": string,"proyecto_estado": Database["public"]['Enums']["estado_proyecto"],"proyecto_nombre": string
            }[]
                           },
"prestar_herramienta":
{ Args: { "p_devolver_antes_de"?: string,"p_herramienta": string,"p_notas"?: string,"p_responsable_nombre"?: string,"p_responsable_usuario"?: string }; Returns: string
                           },
"proyeccion_cierre":
{ Args: { "p_proyecto": string }; Returns: {
              "asignado_usd": number,"comprometido_usd": number,"ejecutado_usd": number,"imprevistos_abiertos_usd": number,"lineas_sin_precio": number,"por_comprar_usd": number,"proyectado_usd": number,"saldo_proyectado_usd": number
            }[]
                           },
"reabrir_proyecto":
{ Args: { "p_motivo": string,"p_proyecto": string }; Returns: undefined
                           },
"rechazar_solicitud_herramienta":
{ Args: { "p_motivo": string,"p_solicitud": string }; Returns: undefined
                           },
"recibir_traslado":
{ Args: { "p_lineas"?: Json,"p_notas"?: string,"p_traslado": string }; Returns: string
                           },
"registrar_ajuste":
{ Args: { "p_lineas": Json,"p_motivo": string,"p_notas"?: string,"p_proyecto": string }; Returns: string
                           },
"registrar_carga_inicial":
{ Args: { "p_lineas": Json,"p_notas"?: string,"p_proyecto": string }; Returns: string
                           },
"registrar_compra_urgente":
{ Args: { "p_comprobante_ruta": string,"p_documento_numero"?: string,"p_documento_tipo"?: Database["public"]['Enums']["tipo_documento"],"p_fecha_compra"?: string,"p_lineas": Json,"p_motivo": string,"p_proveedor"?: string,"p_proveedor_texto"?: string,"p_proyecto": string,"p_total_usd": number }; Returns: string
                           },
"registrar_devolucion":
{ Args: { "p_destino": string,"p_frente"?: string,"p_lineas": Json,"p_notas"?: string,"p_persona_nombre"?: string,"p_persona_usuario"?: string,"p_proyecto": string }; Returns: string
                           },
"registrar_documento":
{ Args: { "p_archivo_nombre": string,"p_frente"?: string,"p_mime": string,"p_nombre": string,"p_notas"?: string,"p_periodo"?: string,"p_proyecto": string,"p_ruta": string,"p_tamano": number,"p_tipo": string }; Returns: string
                           },
"registrar_entrada":
{ Args: { "p_comprobante_ruta": string,"p_documento_numero": string,"p_documento_tipo": Database["public"]['Enums']["tipo_documento"],"p_lineas": Json,"p_notas"?: string,"p_numero_oc"?: string,"p_proveedor": string,"p_proyecto": string,"p_requisicion"?: string }; Returns: string
                           },
"registrar_recoleccion":
{ Args: { "p_foto_ruta"?: string,"p_notas"?: string,"p_requisicion": string }; Returns: string
                           },
"registrar_salida":
{ Args: { "p_destino": string,"p_frente"?: string,"p_lineas": Json,"p_notas"?: string,"p_persona_nombre"?: string,"p_persona_usuario"?: string,"p_proyecto": string,"p_ubicacion_obra"?: string }; Returns: string
                           },
"registrar_traslado":
{ Args: { "p_destino": string,"p_lineas": Json,"p_motivo": string,"p_notas"?: string,"p_proyecto": string }; Returns: string
                           },
"resumen_cierre":
{ Args: { "p_proyecto": string }; Returns: Json
                           },
"resumen_precios_pagados":
{ Args: { "p_material": string }; Returns: {
              "cantidad_compras": number,"maximo": number,"minimo": number,"promedio_ponderado": number,"ultima_fecha": string,"ultimo_estimado": boolean,"ultimo_precio": number,"ultimo_proveedor": string
            }[]
                           },
"revertir_movimiento":
{ Args: { "p_motivo": string,"p_movimiento": string }; Returns: string
                           },
"revisar_entrada":
{ Args: { "p_comentario": string,"p_movimiento": string }; Returns: undefined
                           },
"siguiente_codigo_herramienta":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"solicitar_herramienta":
{ Args: { "p_devolver_antes_de"?: string,"p_herramienta": string,"p_notas"?: string }; Returns: string
                           },
"soy_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"valorizar_linea":
{ Args: { "p_costo_unitario": number,"p_linea": string,"p_nota"?: string }; Returns: undefined
                           }
          }
          Enums: {
            "condicion_herramienta": "buena"|"danada"|"extraviada","estado_compra_urgente": "pendiente"|"confirmada"|"aprobada"|"rechazada","estado_conteo": "en_curso"|"aplicado"|"cancelado","estado_herramienta": "disponible"|"prestada"|"mantenimiento"|"danada"|"extraviada"|"baja","estado_proyecto": "activo"|"archivado","estado_requisicion": "borrador"|"enviada"|"aprobada"|"rechazada"|"comprada"|"recibida","estado_solicitud_herramienta": "pendiente"|"despachada"|"rechazada"|"cancelada","estado_traslado": "en_camino"|"recibido"|"cancelado","rol_proyecto": "compras"|"gerente"|"jefe_bodega"|"bodeguero"|"residente"|"residente_suplente"|"supervisor"|"tecnico"|"auxiliar"|"lectura"|"transporte","tipo_documento": "factura"|"ccf"|"ticket"|"remision"|"otro","tipo_movimiento": "carga_inicial"|"entrada"|"compra_urgente"|"salida"|"devolucion"|"traslado"|"ajuste"|"reversion","tipo_proveedor": "empresa"|"ferreteria"|"persona","tipo_sugerencia": "pregunta"|"sugerencia"|"problema","tipo_unidad": "conteo"|"longitud"|"peso"|"volumen"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "condicion_herramienta": ["buena", "danada", "extraviada"],"estado_compra_urgente": ["pendiente", "confirmada", "aprobada", "rechazada"],"estado_conteo": ["en_curso", "aplicado", "cancelado"],"estado_herramienta": ["disponible", "prestada", "mantenimiento", "danada", "extraviada", "baja"],"estado_proyecto": ["activo", "archivado"],"estado_requisicion": ["borrador", "enviada", "aprobada", "rechazada", "comprada", "recibida"],"estado_solicitud_herramienta": ["pendiente", "despachada", "rechazada", "cancelada"],"estado_traslado": ["en_camino", "recibido", "cancelado"],"rol_proyecto": ["compras", "gerente", "jefe_bodega", "bodeguero", "residente", "residente_suplente", "supervisor", "tecnico", "auxiliar", "lectura", "transporte"],"tipo_documento": ["factura", "ccf", "ticket", "remision", "otro"],"tipo_movimiento": ["carga_inicial", "entrada", "compra_urgente", "salida", "devolucion", "traslado", "ajuste", "reversion"],"tipo_proveedor": ["empresa", "ferreteria", "persona"],"tipo_sugerencia": ["pregunta", "sugerencia", "problema"],"tipo_unidad": ["conteo", "longitud", "peso", "volumen"]
          }
        }
} as const
