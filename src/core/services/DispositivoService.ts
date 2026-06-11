import { SPRING_BOOT_URL } from '../config/apollo';

// Extraer el base URL de Spring Boot (ej. http://192.168.0.6:8082)
const SPRING_BOOT_REST_BASE = SPRING_BOOT_URL.replace('/graphql', '');

export interface RegistrarTokenInput {
  email?: string;
  userId?: string;
  fcmToken: string;
}

export const DispositivoService = {
  registrarToken: async (input: RegistrarTokenInput): Promise<boolean> => {
    try {
      const response = await fetch(`${SPRING_BOOT_REST_BASE}/api/dispositivos/registrar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error('Error al registrar token FCM en backend:', errText);
        return false;
      }

      const resData = await response.json();
      console.log('Token FCM registrado exitosamente en backend:', resData);
      return true;
    } catch (e) {
      console.error('Error de red al registrar token FCM:', e);
      return false;
    }
  },
};
