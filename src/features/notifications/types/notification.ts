/** Un aviso in-app, con el texto ya armado por el servidor (ENG-69). */
export interface InAppNotification {
  id: string;
  type: string;
  appointmentId: string | null;
  /** Conversación de un aviso de mensaje nuevo (ENG-70): tocarlo lleva al chat. */
  conversationId?: string | null;
  /** Profesional de un aviso al admin de su cuenta de MercadoPago (ENG-259): tocarlo lleva a su detalle. */
  professionalId?: string | null;
  /** Consulta de un aviso de resumen con IA listo (ENG-214): tocarlo lleva a revisarlo. */
  consultationId?: string;
  title: string;
  body: string;
  /** ISO-8601. */
  createdAt: string;
  /** ISO-8601, o `null` si todavía no se leyó. */
  readAt: string | null;
}

/** `GET /notifications/me`: los últimos avisos y cuántos están sin leer. */
export interface InAppInbox {
  unreadCount: number;
  notifications: InAppNotification[];
}
