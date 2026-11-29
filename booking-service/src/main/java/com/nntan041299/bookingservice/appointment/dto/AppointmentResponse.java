package com.nntan041299.bookingservice.appointment.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;

@Getter
@AllArgsConstructor
public class AppointmentResponse {

    private Long id;
    private Long customerId;
    private Long employeeId;
    private String employeeName;
    private Long serviceId;
    private String serviceName;
    private int durationMinutes;
    private LocalDateTime startAt;
    private LocalDateTime endAt;
    private BigDecimal price;
    private boolean paid;
    /** {@code WAITING_PAYMENT} until the customer pays, {@code EXPIRED} if they did not; then {@code UPCOMING} until the appointment ends, then {@code COMPLETED}. */
    private AppointmentViewStatus status;
    private String note;
    /** The moment the payment hold ends (UTC); {@code null} unless the status is {@code WAITING_PAYMENT}. */
    private Instant paymentExpiresAt;
    /** How many minutes a customer has to pay after booking. */
    private long paymentWindowMinutes;
}
