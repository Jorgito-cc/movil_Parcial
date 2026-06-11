import React from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, Pressable } from 'react-native';
import { useQuery } from '@apollo/client/react';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, BorderRadius, Shadows } from '../../../core/config/theme';
import { LISTAR_POSTULACIONES } from '../../../data/datasources/graphql/queries';
import { useAuth } from '../../../core/context/AuthContext';

export default function MyApplicationsScreen() {
  const { user } = useAuth();
  const { data, loading, error, refetch } = useQuery<any>(LISTAR_POSTULACIONES, {
    context: { clientName: 'springboot' },
  });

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
        <Text style={styles.errorText}>Error al cargar postulaciones</Text>
        <Pressable onPress={() => refetch()} style={styles.retryBtn}>
          <Text style={styles.retryText}>Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  // Filter applications by current logged in user
  const myApplications = data?.listarPostulaciones?.filter((p: any) => p.candidato?.id === user?.id) || [];

  const getPhaseColor = (fase: string) => {
    switch (fase?.toLowerCase()) {
      case 'recibido': return Colors.info;
      case 'entrevista': return Colors.warning;
      case 'aceptado': return Colors.success;
      case 'rechazado': return Colors.error;
      default: return Colors.textTertiary;
    }
  };

  return (
    <View style={styles.container}>
      {myApplications.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="document-text-outline" size={64} color={Colors.border} />
          <Text style={styles.emptyText}>Aún no tienes postulaciones activas.</Text>
        </View>
      ) : (
        <FlatList
          data={myApplications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.title}>{item.oferta?.titulo}</Text>
                <View style={[styles.badge, { backgroundColor: getPhaseColor(item.fase_alcanzada) + '20' }]}>
                  <Text style={[styles.badgeText, { color: getPhaseColor(item.fase_alcanzada) }]}>
                    {item.fase_alcanzada}
                  </Text>
                </View>
              </View>
              
              <View style={styles.companyRow}>
                <Ionicons name="business" size={16} color={Colors.textSecondary} />
                <Text style={styles.companyName}>
                  {item.oferta?.reclutador?.empresa?.nombre_comercial || 'Empresa'}
                </Text>
              </View>

              <View style={styles.detailsRow}>
                <Text style={styles.detailText}>
                  <Ionicons name="cash-outline" size={15} color={Colors.success} style={{ marginRight: 2 }} /> 
                  ${item.oferta?.sueldo} USD
                </Text>
                <Text style={styles.detailText}>
                  <Ionicons name="calendar-outline" size={15} color={Colors.textSecondary} style={{ marginRight: 2 }} /> 
                  {item.fecha}
                </Text>
              </View>

              <View style={styles.blockchainSeal}>
                <Ionicons name="shield-checkmark" size={14} color="#16a34a" />
                <Text style={styles.blockchainText}>Auditoría Blockchain Activa</Text>
              </View>
            </View>
          )}
        />
      )}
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
  detailsRow: {
    flexDirection: 'row',
    gap: Spacing.lg,
    marginTop: Spacing.xs,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  detailText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontWeight: '500',
    flexDirection: 'row',
    alignItems: 'center',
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
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
    backgroundColor: '#F1F5F9',
  },
  emptyText: {
    marginTop: Spacing.md,
    color: Colors.textTertiary,
    fontSize: FontSize.md,
    textAlign: 'center',
  },
  blockchainSeal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: Spacing.sm,
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    alignSelf: 'flex-start',
  },
  blockchainText: {
    fontSize: FontSize.xs,
    color: '#16a34a',
    fontWeight: 'bold',
  }
});
