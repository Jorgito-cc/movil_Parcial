import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, Pressable, Alert } from 'react-native';
import { useQuery, useMutation } from '@apollo/client/react';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { Colors, Spacing, FontSize, BorderRadius, Shadows } from '../../../core/config/theme';
import { LISTAR_OFERTAS } from '../../../data/datasources/graphql/queries';
import { CREAR_POSTULACION } from '../../../data/datasources/graphql/mutations';
import { useAuth } from '../../../core/context/AuthContext';
import { NESTJS_URL } from '../../../core/config/apollo';

const getBadgeStyles = (modalidad: string) => {
  const mod = modalidad?.toLowerCase() || '';
  if (mod.includes('remot')) {
    return {
      bg: 'rgba(16, 185, 129, 0.1)',
      text: '#059669',
    };
  }
  if (mod.includes('presenc')) {
    return {
      bg: 'rgba(91, 75, 219, 0.1)',
      text: '#5B4BDB',
    };
  }
  return {
    bg: 'rgba(245, 158, 11, 0.1)',
    text: '#D97706',
  };
};

const formatDate = (dateStr: string) => {
  if (!dateStr) return '-';
  try {
    if (dateStr.includes('T')) {
      const part = dateStr.split('T')[0];
      const parts = part.split('-');
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
    }
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parts[0];
      const month = parts[1];
      const day = parts[2].substring(0, 2);
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  } catch (e) {
    return dateStr;
  }
};

export default function JobOffersScreen() {
  const { user } = useAuth();
  const { data, loading, error, refetch } = useQuery<any>(LISTAR_OFERTAS, {
    context: { clientName: 'springboot' },
  });

  const [crearPostulacion] = useMutation<any, any>(CREAR_POSTULACION, {
    context: { clientName: 'springboot' },
  });

  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const handleApply = async (ofertaId: string) => {
    try {
      // 1. Pick PDF
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const fileAsset = result.assets[0];
      setUploadingId(ofertaId);

      // 2. Upload to NestJS via manual multipart GraphQL request
      const formData = new FormData();
      
      const operations = {
        query: `mutation SubirDocumento($file: Upload!, $usuarioId: String!) { subirDocumento(file: $file, usuarioId: $usuarioId) { id } }`,
        variables: {
          file: null,
          usuarioId: user?.id
        }
      };
      
      formData.append('operations', JSON.stringify(operations));
      formData.append('map', JSON.stringify({ '0': ['variables.file'] }));
      
      const fileResponse = await fetch(fileAsset.uri);
      const fileBlob = await fileResponse.blob();

      formData.append('0', fileBlob, fileAsset.name || 'cv.pdf');

      const response = await fetch(NESTJS_URL, {
        method: 'POST',
        headers: {
          // Apollo auth header
          'apollo-require-preflight': 'true',
        },
        body: formData,
      });

      const responseData = await response.json();
      
      if (responseData.errors) {
        throw new Error(responseData.errors[0].message);
      }

      const cvId = responseData.data.subirDocumento.id;

      // 3. Create Postulacion in Spring Boot
      await crearPostulacion({
        variables: {
          faseAlcanzada: 'Recibido',
          idCv: cvId,
          candidatoId: user?.id,
          ofertaId: ofertaId
        }
      });

      Alert.alert('¡Éxito!', 'Te has postulado correctamente.');
    } catch (err: any) {
      console.error(err);
      Alert.alert('Error', 'No se pudo completar la postulación: ' + err.message);
    } finally {
      setUploadingId(null);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Error al cargar ofertas</Text>
        <Pressable onPress={() => refetch()} style={styles.retryBtn}>
          <Text style={styles.retryText}>Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  const ofertas = data?.listarOfertas || [];

  return (
    <View style={styles.container}>
      <FlatList
        data={ofertas}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const badgeStyle = getBadgeStyles(item.modalidad_trabajo);
          return (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.title}>{item.titulo}</Text>
                <View style={[styles.badge, { backgroundColor: badgeStyle.bg }]}>
                  <Text style={[styles.badgeText, { color: badgeStyle.text }]}>
                    {item.modalidad_trabajo}
                  </Text>
                </View>
              </View>
              
              <View style={styles.companyRow}>
                <Ionicons name="business" size={16} color={Colors.textSecondary} />
                <Text style={styles.companyName}>
                  {item.reclutador?.empresa?.nombre_comercial || 'Empresa Anónima'}
                </Text>
              </View>
              
              <Text style={styles.description} numberOfLines={3}>
                {item.descripcion}
              </Text>
              
              {/* Dates Row */}
              <View style={styles.datesRow}>
                <View style={styles.dateItem}>
                  <Ionicons name="calendar-outline" size={14} color={Colors.textSecondary} style={{ marginRight: 4 }} />
                  <Text style={styles.dateText}>Publicado: {formatDate(item.fecha_publicacion)}</Text>
                </View>
                <View style={styles.dateItem}>
                  <Ionicons name="alarm-outline" size={14} color={Colors.textSecondary} style={{ marginRight: 4 }} />
                  <Text style={styles.dateText}>
                    Vence: {item.fecha_vencimiento ? formatDate(item.fecha_vencimiento) : 'Sin límite'}
                  </Text>
                </View>
              </View>

              <View style={styles.footer}>
                <View style={styles.salaryContainer}>
                  <Ionicons name="cash-outline" size={18} color={Colors.success} style={{ marginRight: 4 }} />
                  <Text style={styles.salary}>${item.sueldo} USD</Text>
                </View>
                
                <Pressable 
                  style={({ pressed }) => [
                    styles.applyButton, 
                    pressed && styles.applyButtonPressed,
                    uploadingId === item.id && styles.applyingButton
                  ]}
                  onPress={() => handleApply(item.id)}
                  disabled={uploadingId === item.id}
                >
                  {uploadingId === item.id ? (
                    <ActivityIndicator color={Colors.textWhite} size="small" />
                  ) : (
                    <>
                      <Ionicons name="document-attach-outline" size={16} color={Colors.textWhite} />
                      <Text style={styles.applyText}>Aplicar con CV</Text>
                    </>
                  )}
                </Pressable>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9', // cardAlt background color to contrast cards
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },
  list: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  card: {
    backgroundColor: '#FFFFFF', // solid white cards
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0', // subtle border
    ...Shadows.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.sm,
  },
  title: {
    fontSize: FontSize.md + 1,
    fontWeight: '700',
    color: Colors.textPrimary,
    flex: 1,
    lineHeight: 22,
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.full, // pill badge
    marginLeft: Spacing.sm,
  },
  badgeText: {
    fontSize: FontSize.xs - 1,
    fontWeight: 'bold',
  },
  companyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  companyName: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontWeight: '600',
    marginLeft: 6,
  },
  description: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginBottom: Spacing.md,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.xs,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  salaryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  salary: {
    fontSize: FontSize.md,
    fontWeight: 'bold',
    color: Colors.success,
  },
  applyButton: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.full, // pill button shape
    gap: 6,
    ...Shadows.button,
  },
  applyButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  applyingButton: {
    opacity: 0.7,
  },
  applyText: {
    color: Colors.textWhite,
    fontWeight: '700',
    fontSize: FontSize.sm,
  },
  errorText: {
    color: Colors.error,
    marginBottom: Spacing.md,
  },
  retryBtn: {
    padding: Spacing.sm,
    backgroundColor: Colors.primaryFaded,
    borderRadius: BorderRadius.sm,
  },
  retryText: {
    color: Colors.primary,
  },
  datesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  dateItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateText: {
    fontSize: FontSize.xs - 1,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
});
